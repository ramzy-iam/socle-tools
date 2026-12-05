// Shared by the test files; each uses only part of it.
#![allow(clippy::unwrap_used, dead_code)]

use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::{Arc, Mutex};
use std::thread;

/// Serves files over plain http on 127.0.0.1, answers `Range: bytes=<start>-` requests, and can
/// break the connection halfway through a file once.
pub struct Server {
    pub address: String,
    pub state: Arc<Mutex<ServerState>>,
}

#[derive(Default)]
pub struct ServerState {
    pub files: HashMap<String, Vec<u8>>,
    /// A file whose next answer stops after this many bytes.
    cut: Option<(String, usize)>,
    /// Each request: the path and its `Range` header.
    requests: Vec<(String, Option<String>)>,
}

impl Server {
    pub fn start() -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = format!("http://{}", listener.local_addr().unwrap());
        let state = Arc::new(Mutex::new(ServerState::default()));
        let shared = Arc::clone(&state);
        thread::spawn(move || {
            for stream in listener.incoming().flatten() {
                answer(stream, &shared);
            }
        });
        Self { address, state }
    }

    pub fn put(&self, path: &str, bytes: impl Into<Vec<u8>>) -> String {
        let mut state = self.state.lock().unwrap();
        state.files.insert(path.to_owned(), bytes.into());
        format!("{}{path}", self.address)
    }

    pub fn cut_once(&self, path: &str, after: usize) {
        self.state.lock().unwrap().cut = Some((path.to_owned(), after));
    }

    pub fn requests(&self, path: &str) -> Vec<Option<String>> {
        let state = self.state.lock().unwrap();
        state
            .requests
            .iter()
            .filter(|(requested, _)| requested == path)
            .map(|(_, range)| range.clone())
            .collect()
    }
}

fn answer(mut stream: TcpStream, state: &Mutex<ServerState>) {
    let mut reader = BufReader::new(stream.try_clone().unwrap());
    let mut request_line = String::new();
    reader.read_line(&mut request_line).unwrap();
    let path = request_line.split(' ').nth(1).unwrap_or("/").to_owned();
    let mut range = None;
    loop {
        let mut line = String::new();
        reader.read_line(&mut line).unwrap();
        let line = line.trim_end();
        if line.is_empty() {
            break;
        }
        if let Some((name, value)) = line.split_once(':')
            && name.eq_ignore_ascii_case("range")
        {
            range = Some(value.trim().to_owned());
        }
    }

    let mut state = state.lock().unwrap();
    state.requests.push((path.clone(), range.clone()));
    let Some(body) = state.files.get(&path).cloned() else {
        // Whether the client reads the refusal does not matter to any test.
        let _ = stream
            .write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
        return;
    };
    let start: usize = range
        .as_deref()
        .and_then(|range| range.strip_prefix("bytes="))
        .and_then(|range| range.strip_suffix('-'))
        .map_or(0, |start| start.parse().unwrap());
    let head = if range.is_some() {
        format!(
            "HTTP/1.1 206 Partial Content\r\nContent-Length: {}\r\nContent-Range: bytes {start}-{}/{}\r\nConnection: close\r\n\r\n",
            body.len() - start,
            body.len() - 1,
            body.len()
        )
    } else {
        format!(
            "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
            body.len()
        )
    };
    let sent = match state.cut.take() {
        Some((cut_path, after)) if cut_path == path => after,
        other => {
            state.cut = other;
            body.len()
        }
    };
    drop(state);
    // The client may close first when it refuses the answer; that is not the test's failure.
    let _ = stream
        .write_all(head.as_bytes())
        .and_then(|()| stream.write_all(&body[start..sent.max(start)]));
}
