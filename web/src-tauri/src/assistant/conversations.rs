use super::ChatMessage;
use crate::{CommandError, Database};
use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

const DEFAULT_TITLE: &str = "Cuộc trò chuyện mới";
const MAX_CONTEXT_MESSAGES: usize = 20;
const MAX_CONTEXT_BYTES: usize = 32 * 1024;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ThreadSummary {
    pub(crate) id: String,
    pub(crate) title: String,
    pub(crate) provider_id: Option<String>,
    pub(crate) model_id: Option<String>,
    pub(crate) archived: bool,
    pub(crate) created_at_utc: String,
    pub(crate) updated_at_utc: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ThreadMessage {
    pub(crate) id: String,
    pub(crate) sequence: i64,
    pub(crate) role: String,
    pub(crate) content: String,
    pub(crate) created_at_utc: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ThreadDetail {
    #[serde(flatten)]
    pub(crate) thread: ThreadSummary,
    pub(crate) messages: Vec<ThreadMessage>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct CreateThreadInput {
    pub(crate) title: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct RenameThreadInput {
    pub(crate) thread_id: String,
    pub(crate) title: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ThreadActionInput {
    pub(crate) thread_id: String,
    pub(crate) confirmation: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct RecordExchangeInput {
    pub(crate) thread_id: String,
    pub(crate) user_text: String,
    pub(crate) assistant_text: String,
    pub(crate) provider_id: Option<String>,
    pub(crate) model_id: Option<String>,
}

fn valid_id(value: &str) -> Result<&str, CommandError> {
    Uuid::parse_str(value)
        .map(|_| value)
        .map_err(|_| CommandError::validation("Thread ID không hợp lệ"))
}

fn title(value: &str) -> Result<String, CommandError> {
    let value = value.trim();
    if value.is_empty() || value.chars().count() > 120 {
        return Err(CommandError::validation(
            "Tiêu đề thread phải dài 1..120 ký tự",
        ));
    }
    Ok(value.to_owned())
}

fn content(value: &str, label: &str) -> Result<String, CommandError> {
    let value = value.trim();
    if value.is_empty() || value.len() > 65_536 {
        return Err(CommandError::validation(format!(
            "{label} phải dài 1..65536 bytes"
        )));
    }
    Ok(value.to_owned())
}

fn map_thread(row: &rusqlite::Row<'_>) -> rusqlite::Result<ThreadSummary> {
    Ok(ThreadSummary {
        id: row.get(0)?,
        title: row.get(1)?,
        provider_id: row.get(2)?,
        model_id: row.get(3)?,
        archived: row.get(4)?,
        created_at_utc: row.get(5)?,
        updated_at_utc: row.get(6)?,
    })
}

pub(crate) fn list(db: &Database) -> Result<Vec<ThreadSummary>, CommandError> {
    let connection = db.0.lock().map_err(|_| CommandError::database())?;
    let mut statement = connection.prepare("SELECT id,title,provider_id,model_id,archived,created_at_utc,updated_at_utc FROM assistant_threads WHERE archived=0 ORDER BY updated_at_utc DESC,id DESC").map_err(|_| CommandError::database())?;
    let threads = statement
        .query_map([], map_thread)
        .map_err(|_| CommandError::database())?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|_| CommandError::database())?;
    Ok(threads)
}

pub(crate) fn create(
    db: &Database,
    input: CreateThreadInput,
) -> Result<ThreadDetail, CommandError> {
    let id = Uuid::new_v4().to_string();
    let title = input
        .title
        .as_deref()
        .map(title)
        .transpose()?
        .unwrap_or_else(|| DEFAULT_TITLE.to_owned());
    db.0.lock()
        .map_err(|_| CommandError::database())?
        .execute(
            "INSERT INTO assistant_threads(id,title) VALUES(?1,?2)",
            params![id, title],
        )
        .map_err(|_| CommandError::database())?;
    load(db, &id)
}

pub(crate) fn load(db: &Database, id: &str) -> Result<ThreadDetail, CommandError> {
    valid_id(id)?;
    let connection = db.0.lock().map_err(|_| CommandError::database())?;
    let thread = connection.query_row("SELECT id,title,provider_id,model_id,archived,created_at_utc,updated_at_utc FROM assistant_threads WHERE id=?1",[id],map_thread).optional().map_err(|_|CommandError::database())?.ok_or_else(||CommandError::typed("thread_not_found","Không tìm thấy thread"))?;
    let mut statement = connection.prepare("SELECT id,sequence,role,content,created_at_utc FROM assistant_messages WHERE thread_id=?1 ORDER BY sequence").map_err(|_|CommandError::database())?;
    let messages = statement
        .query_map([id], |row| {
            Ok(ThreadMessage {
                id: row.get(0)?,
                sequence: row.get(1)?,
                role: row.get(2)?,
                content: row.get(3)?,
                created_at_utc: row.get(4)?,
            })
        })
        .map_err(|_| CommandError::database())?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|_| CommandError::database())?;
    Ok(ThreadDetail { thread, messages })
}

pub(crate) fn rename(
    db: &Database,
    input: RenameThreadInput,
) -> Result<ThreadDetail, CommandError> {
    valid_id(&input.thread_id)?;
    let title = title(&input.title)?;
    let changed = db
        .0
        .lock()
        .map_err(|_| CommandError::database())?
        .execute(
            "UPDATE assistant_threads SET title=?1,updated_at_utc=CURRENT_TIMESTAMP WHERE id=?2",
            params![title, input.thread_id],
        )
        .map_err(|_| CommandError::database())?;
    if changed == 0 {
        return Err(CommandError::typed(
            "thread_not_found",
            "Không tìm thấy thread",
        ));
    }
    load(db, &input.thread_id)
}

pub(crate) fn archive(db: &Database, input: ThreadActionInput) -> Result<(), CommandError> {
    valid_id(&input.thread_id)?;
    db.0.lock()
        .map_err(|_| CommandError::database())?
        .execute(
            "UPDATE assistant_threads SET archived=1,updated_at_utc=CURRENT_TIMESTAMP WHERE id=?1",
            [input.thread_id],
        )
        .map_err(|_| CommandError::database())?;
    Ok(())
}

pub(crate) fn delete(db: &Database, input: ThreadActionInput) -> Result<(), CommandError> {
    valid_id(&input.thread_id)?;
    if input.confirmation.as_deref() != Some("DELETE") {
        return Err(CommandError::validation("Cần xác nhận DELETE"));
    }
    db.0.lock()
        .map_err(|_| CommandError::database())?
        .execute(
            "DELETE FROM assistant_threads WHERE id=?1",
            [input.thread_id],
        )
        .map_err(|_| CommandError::database())?;
    Ok(())
}

pub(crate) fn context(
    db: &Database,
    id: &str,
    user_text: &str,
) -> Result<Vec<ChatMessage>, CommandError> {
    valid_id(id)?;
    let user_text = content(user_text, "Tin nhắn")?;
    let connection = db.0.lock().map_err(|_| CommandError::database())?;
    let exists = connection
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM assistant_threads WHERE id=?1 AND archived=0)",
            [id],
            |row| row.get::<_, bool>(0),
        )
        .map_err(|_| CommandError::database())?;
    if !exists {
        return Err(CommandError::typed(
            "thread_not_found",
            "Không tìm thấy thread active",
        ));
    }
    let mut statement = connection.prepare("SELECT role,content FROM assistant_messages WHERE thread_id=?1 ORDER BY sequence DESC LIMIT ?2").map_err(|_|CommandError::database())?;
    let mut messages = statement
        .query_map(params![id, MAX_CONTEXT_MESSAGES as i64 - 1], |row| {
            Ok(ChatMessage {
                role: row.get(0)?,
                content: row.get(1)?,
            })
        })
        .map_err(|_| CommandError::database())?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|_| CommandError::database())?;
    messages.reverse();
    messages.push(ChatMessage {
        role: "user".into(),
        content: user_text,
    });
    while messages
        .iter()
        .map(|item| item.content.len())
        .sum::<usize>()
        > MAX_CONTEXT_BYTES
        && messages.len() > 1
    {
        messages.remove(0);
    }
    Ok(messages)
}

pub(crate) fn record_exchange(
    db: &Database,
    input: RecordExchangeInput,
) -> Result<ThreadDetail, CommandError> {
    valid_id(&input.thread_id)?;
    let user = content(&input.user_text, "Tin nhắn User")?;
    let assistant = content(&input.assistant_text, "Tin nhắn assistant")?;
    let mut connection = db.0.lock().map_err(|_| CommandError::database())?;
    let transaction = connection
        .transaction()
        .map_err(|_| CommandError::database())?;
    let next = transaction
        .query_row(
            "SELECT COALESCE(MAX(sequence),0)+1 FROM assistant_messages WHERE thread_id=?1",
            [&input.thread_id],
            |row| row.get::<_, i64>(0),
        )
        .map_err(|_| CommandError::database())?;
    let count = transaction
        .query_row(
            "SELECT COUNT(*) FROM assistant_messages WHERE thread_id=?1",
            [&input.thread_id],
            |row| row.get::<_, i64>(0),
        )
        .map_err(|_| CommandError::database())?;
    if count == 0 {
        let first_line = user.lines().next().unwrap_or(DEFAULT_TITLE);
        let generated = first_line.chars().take(60).collect::<String>();
        transaction
            .execute(
                "UPDATE assistant_threads SET title=?1 WHERE id=?2",
                params![generated, input.thread_id],
            )
            .map_err(|_| CommandError::database())?;
    }
    let inserted = transaction.execute("UPDATE assistant_threads SET provider_id=?1,model_id=?2,updated_at_utc=CURRENT_TIMESTAMP WHERE id=?3 AND archived=0",params![input.provider_id,input.model_id,input.thread_id]).map_err(|_|CommandError::database())?;
    if inserted == 0 {
        return Err(CommandError::typed(
            "thread_not_found",
            "Không tìm thấy thread active",
        ));
    }
    transaction.execute("INSERT INTO assistant_messages(id,thread_id,sequence,role,content) VALUES(?1,?2,?3,'user',?4)",params![Uuid::new_v4().to_string(),input.thread_id,next,user]).map_err(|_|CommandError::database())?;
    transaction.execute("INSERT INTO assistant_messages(id,thread_id,sequence,role,content) VALUES(?1,?2,?3,'assistant',?4)",params![Uuid::new_v4().to_string(),input.thread_id,next+1,assistant]).map_err(|_|CommandError::database())?;
    transaction.commit().map_err(|_| CommandError::database())?;
    drop(connection);
    load(db, &input.thread_id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::migrations;
    use rusqlite::Connection;
    use std::{path::PathBuf, sync::Mutex};

    fn database() -> Database {
        let mut connection = Connection::open_in_memory().unwrap();
        connection
            .pragma_update(None, "foreign_keys", "ON")
            .unwrap();
        migrations::run(&mut connection).unwrap();
        Database(Mutex::new(connection), PathBuf::from("threads-test.db"))
    }

    #[test]
    fn thread_lifecycle_and_atomic_exchange_are_local() {
        let db = database();
        let thread = create(&db, CreateThreadInput { title: None }).unwrap();
        assert_eq!(thread.thread.title, DEFAULT_TITLE);
        let saved = record_exchange(
            &db,
            RecordExchangeInput {
                thread_id: thread.thread.id.clone(),
                user_text: "Giúp tôi tăng cơ\nchi tiết".into(),
                assistant_text: "Được.".into(),
                provider_id: None,
                model_id: None,
            },
        )
        .unwrap();
        assert_eq!(saved.thread.title, "Giúp tôi tăng cơ");
        assert_eq!(saved.messages.len(), 2);
        rename(
            &db,
            RenameThreadInput {
                thread_id: thread.thread.id.clone(),
                title: " Kế hoạch tuần ".into(),
            },
        )
        .unwrap();
        assert_eq!(list(&db).unwrap()[0].title, "Kế hoạch tuần");
        archive(
            &db,
            ThreadActionInput {
                thread_id: thread.thread.id.clone(),
                confirmation: None,
            },
        )
        .unwrap();
        assert!(list(&db).unwrap().is_empty());
        delete(
            &db,
            ThreadActionInput {
                thread_id: thread.thread.id.clone(),
                confirmation: Some("DELETE".into()),
            },
        )
        .unwrap();
        assert!(load(&db, &thread.thread.id).is_err());
    }

    #[test]
    fn context_is_bounded_and_delete_requires_confirmation() {
        let db = database();
        let thread = create(
            &db,
            CreateThreadInput {
                title: Some("Thread".into()),
            },
        )
        .unwrap();
        for index in 0..24 {
            record_exchange(
                &db,
                RecordExchangeInput {
                    thread_id: thread.thread.id.clone(),
                    user_text: format!("user-{index}"),
                    assistant_text: format!("assistant-{index}"),
                    provider_id: None,
                    model_id: None,
                },
            )
            .unwrap();
        }
        let context = context(&db, &thread.thread.id, "latest").unwrap();
        assert_eq!(context.len(), MAX_CONTEXT_MESSAGES);
        assert_eq!(context.last().unwrap().content, "latest");
        assert!(delete(
            &db,
            ThreadActionInput {
                thread_id: thread.thread.id,
                confirmation: None
            }
        )
        .is_err());
    }

    #[test]
    fn validation_rejects_invalid_ids_titles_content_and_missing_threads() {
        let db = database();
        assert_eq!(
            create(
                &db,
                CreateThreadInput {
                    title: Some("   ".into()),
                },
            )
            .unwrap_err()
            .code,
            "validation_error"
        );
        assert!(create(
            &db,
            CreateThreadInput {
                title: Some("x".repeat(121)),
            },
        )
        .is_err());
        assert_eq!(
            load(&db, "not-a-uuid").unwrap_err().code,
            "validation_error"
        );

        let missing_id = Uuid::new_v4().to_string();
        assert_eq!(
            rename(
                &db,
                RenameThreadInput {
                    thread_id: missing_id.clone(),
                    title: "Tên hợp lệ".into(),
                },
            )
            .unwrap_err()
            .code,
            "thread_not_found"
        );
        assert_eq!(
            context(&db, &missing_id, "Tin nhắn").unwrap_err().code,
            "thread_not_found"
        );

        let thread = create(&db, CreateThreadInput { title: None }).unwrap();
        assert!(context(&db, &thread.thread.id, "   ").is_err());
        assert!(record_exchange(
            &db,
            RecordExchangeInput {
                thread_id: thread.thread.id.clone(),
                user_text: "x".repeat(65_537),
                assistant_text: "Phản hồi".into(),
                provider_id: None,
                model_id: None,
            },
        )
        .is_err());
        assert!(record_exchange(
            &db,
            RecordExchangeInput {
                thread_id: thread.thread.id,
                user_text: "Tin nhắn".into(),
                assistant_text: "   ".into(),
                provider_id: None,
                model_id: None,
            },
        )
        .is_err());
    }

    #[test]
    fn failed_assistant_insert_rolls_back_user_message_and_thread_metadata() {
        let db = database();
        let thread = create(&db, CreateThreadInput { title: None }).unwrap();
        db.0.lock()
            .unwrap()
            .execute_batch(
                "CREATE TRIGGER fail_assistant_message
                 BEFORE INSERT ON assistant_messages
                 WHEN NEW.role = 'assistant'
                 BEGIN
                   SELECT RAISE(ABORT, 'injected assistant insert failure');
                 END;",
            )
            .unwrap();

        let error = record_exchange(
            &db,
            RecordExchangeInput {
                thread_id: thread.thread.id.clone(),
                user_text: "Tiêu đề không được giữ".into(),
                assistant_text: "Phản hồi lỗi".into(),
                provider_id: None,
                model_id: Some("model-test".into()),
            },
        )
        .unwrap_err();
        assert_eq!(error.code, "database_error");

        let unchanged = load(&db, &thread.thread.id).unwrap();
        assert_eq!(unchanged.thread.title, DEFAULT_TITLE);
        assert_eq!(unchanged.thread.model_id, None);
        assert!(unchanged.messages.is_empty());
    }

    #[test]
    fn delete_is_idempotent_and_cascades_messages() {
        let db = database();
        let thread = create(&db, CreateThreadInput { title: None }).unwrap();
        record_exchange(
            &db,
            RecordExchangeInput {
                thread_id: thread.thread.id.clone(),
                user_text: "Câu hỏi".into(),
                assistant_text: "Trả lời".into(),
                provider_id: None,
                model_id: None,
            },
        )
        .unwrap();

        let action = || ThreadActionInput {
            thread_id: thread.thread.id.clone(),
            confirmation: Some("DELETE".into()),
        };
        delete(&db, action()).unwrap();
        delete(&db, action()).unwrap();

        let connection = db.0.lock().unwrap();
        let remaining = connection
            .query_row(
                "SELECT COUNT(*) FROM assistant_messages WHERE thread_id=?1",
                [&thread.thread.id],
                |row| row.get::<_, i64>(0),
            )
            .unwrap();
        assert_eq!(remaining, 0);
    }
}
