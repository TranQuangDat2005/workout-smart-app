use super::proposals::CalorieProposalInput;
use crate::CommandError;
use serde_json::Value;

const MAX_STREAM_BYTES: usize = 256 * 1024;
const MAX_TEXT_BYTES: usize = 64 * 1024;

#[derive(Default)]
pub(crate) struct SseParser {
    buffer: String,
    consumed_bytes: usize,
    pub(crate) text: String,
    pub(crate) proposal: Option<CalorieProposalInput>,
    pub(crate) completed: bool,
}

impl SseParser {
    pub(crate) fn push(&mut self, chunk: &[u8]) -> Result<(), CommandError> {
        self.consumed_bytes += chunk.len();
        if self.consumed_bytes > MAX_STREAM_BYTES {
            return Err(CommandError::typed(
                "provider_protocol_error",
                "Provider response vượt giới hạn",
            ));
        }
        let text = std::str::from_utf8(chunk).map_err(|_| {
            CommandError::typed(
                "provider_protocol_error",
                "Provider stream không phải UTF-8",
            )
        })?;
        self.buffer.push_str(text);
        while let Some(index) = self.buffer.find("\n\n") {
            let event = self.buffer[..index].to_owned();
            self.buffer.drain(..index + 2);
            self.event(&event)?;
        }
        Ok(())
    }

    pub(crate) fn finish(mut self) -> Result<(String, Option<CalorieProposalInput>), CommandError> {
        if !self.buffer.trim().is_empty() {
            let tail = self.buffer.clone();
            self.event(&tail)?;
        }
        if !self.completed {
            return Err(CommandError::typed(
                "provider_protocol_error",
                "Provider stream kết thúc thiếu completion",
            ));
        }
        Ok((self.text, self.proposal))
    }

    fn event(&mut self, event: &str) -> Result<(), CommandError> {
        let data = event
            .lines()
            .filter_map(|line| line.strip_prefix("data: "))
            .collect::<Vec<_>>()
            .join("\n");
        if data.is_empty() {
            return Ok(());
        }
        if data == "[DONE]" {
            self.completed = true;
            return Ok(());
        }
        let value: Value = serde_json::from_str(&data).map_err(|_| {
            CommandError::typed("provider_protocol_error", "Provider event không hợp lệ")
        })?;
        match value
            .get("type")
            .and_then(Value::as_str)
            .unwrap_or_default()
        {
            "response.output_text.delta" => {
                let delta = value.get("delta").and_then(Value::as_str).ok_or_else(|| {
                    CommandError::typed("provider_protocol_error", "Text delta không hợp lệ")
                })?;
                if self.text.len() + delta.len() > MAX_TEXT_BYTES {
                    return Err(CommandError::typed(
                        "provider_protocol_error",
                        "Provider text vượt giới hạn",
                    ));
                }
                self.text.push_str(delta);
            }
            "response.function_call_arguments.done" => {
                if value.get("name").and_then(Value::as_str) != Some("propose_calorie_adjustment") {
                    return Err(CommandError::typed(
                        "proposal_schema_invalid",
                        "Provider trả tool không được phép",
                    ));
                }
                let arguments =
                    value
                        .get("arguments")
                        .and_then(Value::as_str)
                        .ok_or_else(|| {
                            CommandError::typed(
                                "proposal_schema_invalid",
                                "Tool arguments không hợp lệ",
                            )
                        })?;
                self.proposal = Some(serde_json::from_str(arguments).map_err(|_| {
                    CommandError::typed("proposal_schema_invalid", "Tool payload không đúng schema")
                })?);
            }
            "response.completed" => self.completed = true,
            "response.created"
            | "response.in_progress"
            | "response.output_item.added"
            | "response.output_item.done"
            | "response.content_part.added"
            | "response.content_part.done"
            | "response.output_text.done" => {}
            "error" | "response.failed" => {
                return Err(CommandError::typed(
                    "provider_unavailable",
                    "Provider không thể hoàn tất yêu cầu",
                ))
            }
            _ => {
                return Err(CommandError::typed(
                    "provider_protocol_error",
                    "Provider trả event không được hỗ trợ",
                ))
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_fragmented_text_and_strict_tool_payload() {
        let mut parser = SseParser::default();
        parser
            .push(b"data: {\"type\":\"response.output_text.delta\",\"delta\":\"Xin ")
            .unwrap();
        parser.push(b"chao\"}\n\ndata: {\"type\":\"response.function_call_arguments.done\",\"name\":\"propose_calorie_adjustment\",\"arguments\":\"{\\\"kind\\\":\\\"calorie_adjustment\\\",\\\"contractVersion\\\":1,\\\"adjustmentKcal\\\":-300,\\\"reason\\\":\\\"safe\\\"}\"}\n\ndata: {\"type\":\"response.completed\"}\n\n").unwrap();
        let (text, proposal) = parser.finish().unwrap();
        assert_eq!(text, "Xin chao");
        assert_eq!(proposal.unwrap().adjustment_kcal, -300);
    }

    #[test]
    fn rejects_unknown_event_and_unknown_tool_field() {
        let mut parser = SseParser::default();
        assert!(parser.push(b"data: {\"type\":\"unexpected\"}\n\n").is_err());
        let payload = b"data: {\"type\":\"response.function_call_arguments.done\",\"name\":\"propose_calorie_adjustment\",\"arguments\":\"{\\\"kind\\\":\\\"calorie_adjustment\\\",\\\"contractVersion\\\":1,\\\"adjustmentKcal\\\":-300,\\\"reason\\\":\\\"safe\\\",\\\"extra\\\":true}\"}\n\n";
        assert!(SseParser::default().push(payload).is_err());
    }

    #[test]
    fn rejects_stream_encoding_and_size_limits() {
        let mut invalid_utf8 = SseParser::default();
        assert_eq!(
            invalid_utf8.push(&[0xff]).unwrap_err().code,
            "provider_protocol_error"
        );
        let mut oversized = SseParser::default();
        assert_eq!(
            oversized
                .push(&vec![b'x'; MAX_STREAM_BYTES + 1])
                .unwrap_err()
                .code,
            "provider_protocol_error"
        );
        let mut excessive_text = SseParser::default();
        let event = format!(
            "data: {{\"type\":\"response.output_text.delta\",\"delta\":\"{}\"}}\n\n",
            "x".repeat(MAX_TEXT_BYTES + 1)
        );
        assert_eq!(
            excessive_text.push(event.as_bytes()).unwrap_err().code,
            "provider_protocol_error"
        );
    }

    #[test]
    fn finish_requires_completion_and_accepts_tail_or_done_marker() {
        let mut missing = SseParser::default();
        missing
            .push(b"data: {\"type\":\"response.created\"}\n\n")
            .unwrap();
        assert_eq!(
            missing.finish().unwrap_err().code,
            "provider_protocol_error"
        );

        let mut tail = SseParser::default();
        tail.push(b"data: {\"type\":\"response.completed\"}")
            .unwrap();
        assert_eq!(tail.finish().unwrap().0, "");

        let mut done = SseParser::default();
        done.push(b"comment only\n\ndata: [DONE]\n\n").unwrap();
        assert_eq!(done.finish().unwrap().0, "");
    }

    #[test]
    fn rejects_malformed_events_tool_calls_and_provider_failures() {
        for event in [
            "data: not-json\n\n",
            "data: {\"type\":\"response.output_text.delta\"}\n\n",
            "data: {\"type\":\"response.function_call_arguments.done\",\"name\":\"unknown\",\"arguments\":\"{}\"}\n\n",
            "data: {\"type\":\"response.function_call_arguments.done\",\"name\":\"propose_calorie_adjustment\"}\n\n",
            "data: {\"type\":\"response.function_call_arguments.done\",\"name\":\"propose_calorie_adjustment\",\"arguments\":\"not-json\"}\n\n",
            "data: {\"type\":\"error\"}\n\n",
            "data: {\"type\":\"response.failed\"}\n\n",
        ] {
            assert!(SseParser::default().push(event.as_bytes()).is_err());
        }
        let mut ignored = SseParser::default();
        for event_type in [
            "response.created",
            "response.in_progress",
            "response.output_item.added",
            "response.output_item.done",
            "response.content_part.added",
            "response.content_part.done",
            "response.output_text.done",
        ] {
            ignored
                .push(format!("data: {{\"type\":\"{event_type}\"}}\n\n").as_bytes())
                .unwrap();
        }
        ignored
            .push(b"data: {\"type\":\"response.completed\"}\n\n")
            .unwrap();
        assert!(ignored.finish().is_ok());
    }
}
