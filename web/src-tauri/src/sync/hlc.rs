use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Hlc {
    pub(crate) physical_ms: i64,
    pub(crate) counter: i64,
}

impl Hlc {
    pub(crate) fn local(last: Self, now_ms: i64) -> Self {
        if now_ms > last.physical_ms {
            Self {
                physical_ms: now_ms,
                counter: 0,
            }
        } else {
            Self {
                physical_ms: last.physical_ms,
                counter: last.counter + 1,
            }
        }
    }

    pub(crate) fn receive(last: Self, remote: Self, now_ms: i64) -> Self {
        let physical_ms = now_ms.max(last.physical_ms).max(remote.physical_ms);
        let counter = if physical_ms == last.physical_ms && physical_ms == remote.physical_ms {
            last.counter.max(remote.counter) + 1
        } else if physical_ms == last.physical_ms {
            last.counter + 1
        } else if physical_ms == remote.physical_ms {
            remote.counter + 1
        } else {
            0
        };
        Self {
            physical_ms,
            counter,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn local_clock_never_moves_backward() {
        let last = Hlc {
            physical_ms: 100,
            counter: 4,
        };
        assert_eq!(
            Hlc::local(last, 99),
            Hlc {
                physical_ms: 100,
                counter: 5
            }
        );
        assert_eq!(
            Hlc::local(last, 101),
            Hlc {
                physical_ms: 101,
                counter: 0
            }
        );
    }

    #[test]
    fn receive_is_greater_than_both_inputs() {
        let merged = Hlc::receive(
            Hlc {
                physical_ms: 100,
                counter: 4,
            },
            Hlc {
                physical_ms: 100,
                counter: 9,
            },
            90,
        );
        assert_eq!(
            merged,
            Hlc {
                physical_ms: 100,
                counter: 10
            }
        );
        assert_eq!(
            Hlc::receive(
                merged,
                Hlc {
                    physical_ms: 200,
                    counter: 2
                },
                150
            ),
            Hlc {
                physical_ms: 200,
                counter: 3
            }
        );
    }
}
