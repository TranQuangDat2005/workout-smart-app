use crate::Store;
use serde_json::{json, Value};
use tauri::State;

const SYSTEM:&str="Bạn là trợ lý WorkoutSmart. Trả lời bằng tiếng Việt, rõ ràng và ngắn gọn. Không tự nhận đã thay đổi dữ liệu. Không chẩn đoán bệnh.";

fn build(provider: &str, question: &str) -> Result<(&'static str, Value), String> {
    let messages = json!([{"role":"system","content":SYSTEM},{"role":"user","content":question}]);
    match provider{
        "openai"=>Ok(("https://api.openai.com/v1/chat/completions",json!({
            "model":"gpt-5-mini","messages":messages,"max_completion_tokens":1024,"reasoning_effort":"minimal","store":false
        }))),
        "groq"=>Ok(("https://api.groq.com/openai/v1/chat/completions",json!({
            "model":"openai/gpt-oss-20b","messages":messages,"max_completion_tokens":1024,"reasoning_effort":"low","reasoning_format":"hidden"
        }))),
        "openrouter"=>Ok(("https://openrouter.ai/api/v1/chat/completions",json!({
            "model":"openai/gpt-oss-20b","messages":messages,"max_tokens":1024,"provider":{"data_collection":"deny","require_parameters":true}
        }))),
        "gemini"=>Ok(("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent",json!({
            "systemInstruction":{"parts":[{"text":SYSTEM}]},"contents":[{"role":"user","parts":[{"text":question}]}],
            "generationConfig":{"maxOutputTokens":1024,"thinkingConfig":{"thinkingLevel":"minimal"}}
        }))),
        _=>Err("Nhà cung cấp không được hỗ trợ.".into())
    }
}

fn answer(provider: &str, data: &Value) -> Result<String, String> {
    let text = if provider == "gemini" {
        data.pointer("/candidates/0/content/parts")
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
            .filter(|part| part["thought"] != true)
            .filter_map(|part| part["text"].as_str())
            .collect::<Vec<_>>()
            .join("")
    } else {
        data.pointer("/choices/0/message/content")
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_owned()
    };
    if text.trim().is_empty() {
        return Err("Không có câu trả lời. Hãy thử câu hỏi ngắn hơn.".into());
    }
    Ok(text.trim().chars().take(12000).collect())
}

#[tauri::command]
pub async fn ask_provider(
    store: State<'_, Store>,
    provider: String,
    key: String,
    prompt: String,
) -> Result<String, String> {
    if !(8..=512).contains(&key.len()) || !key.bytes().all(|b| b.is_ascii_graphic()) {
        return Err("Kiểm tra lại định dạng khóa API.".into());
    }
    if prompt.trim().is_empty() || prompt.chars().count() > 4000 {
        return Err("Nhập từ 1 đến 4.000 ký tự.".into());
    }
    let (url, body) = build(&provider, prompt.trim())?;
    let req = store.1.post(url).json(&body);
    let req = if provider == "gemini" {
        req.header("x-goog-api-key", &key)
    } else {
        req.bearer_auth(&key)
    };
    let mut response = req
        .send()
        .await
        .map_err(|_| "Không kết nối được dịch vụ AI. Kiểm tra mạng rồi thử lại.")?;
    match response.status().as_u16() {
        200 => {}
        401 | 403 => {
            return Err("Dịch vụ từ chối khóa API. Kiểm tra quyền truy cập mô hình.".into())
        }
        429 => return Err("Đã đạt hạn mức. Hãy kiểm tra tài khoản dịch vụ AI.".into()),
        _ => return Err("Nhà cung cấp không xử lý được câu hỏi.".into()),
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|_| "Mất kết nối với dịch vụ AI.")?
    {
        if bytes.len() + chunk.len() > 1024 * 1024 {
            return Err("Phản hồi vượt giới hạn.".into());
        }
        bytes.extend_from_slice(&chunk);
    }
    let data: Value = serde_json::from_slice(&bytes).map_err(|_| "Phản hồi AI không hợp lệ.")?;
    answer(&provider, &data)
}

#[test]
fn checks_requests_and_responses() {
    for provider in ["openai", "groq", "openrouter", "gemini"] {
        let (url, body) = build(provider, "hello").unwrap();
        assert!(url.starts_with("https://"));
        assert!(body.to_string().contains("hello"));
        assert!(answer(provider, &json!({})).is_err());
    }
    assert!(build("other", "hello").is_err());
    assert_eq!(
        answer("openai", &json!({"choices":[{"message":{"content":"ok"}}]})).unwrap(),
        "ok"
    );
    assert_eq!(answer("gemini",&json!({"candidates":[{"content":{"parts":[{"thought":true,"text":"skip"},{"text":"ok"}]}}]})).unwrap(),"ok");
}
