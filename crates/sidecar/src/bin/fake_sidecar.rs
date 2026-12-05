// Stands in for FFmpeg or qpdf in the tests of the runner, so that they need no real tool. The
// runner puts its own options first; the fake skips them up to the first word it knows:
//
//   echo <output>                  writes its whole argument list to <output>, as JSON
//   print-args …                   prints its whole argument list on standard output, as JSON,
//                                  whatever follows (for yt-dlp, which gets no output file)
//   replay <stdout> <stderr>       prints <stderr> to standard error, then <stdout> to standard
//                                  output, as FFmpeg does with `-progress pipe:1`
//   tree <heartbeat>               starts a child that writes to <heartbeat> every 20 ms, then
//                                  waits forever
//   beat <heartbeat>               the child of `tree`
//   fail                           exits with code 3
//   refuse <stderr>                prints <stderr> to standard error, then exits with code 1, as
//                                  FFmpeg does with an input it cannot read

use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, ExitCode};
use std::time::Duration;
use std::{env, fs, thread};

const MODES: &[&str] = &[
    "echo",
    "print-args",
    "replay",
    "tree",
    "beat",
    "fail",
    "refuse",
];

fn main() -> ExitCode {
    let args: Vec<String> = env::args().skip(1).collect();
    let Some(start) = args.iter().position(|arg| MODES.contains(&arg.as_str())) else {
        eprintln!("fake-sidecar: no mode in {args:?}");
        return ExitCode::from(2);
    };
    let params: Vec<PathBuf> = args[start + 1..].iter().map(PathBuf::from).collect();
    let result = match (args[start].as_str(), params.as_slice()) {
        ("echo", [output]) => echo(&args, output),
        ("print-args", _) => print_args(&args),
        ("replay", [stdout, stderr]) => replay(stdout, stderr),
        ("tree", [heartbeat]) => tree(heartbeat),
        ("beat", [heartbeat]) => beat(heartbeat),
        ("fail", []) => return ExitCode::from(3),
        ("refuse", [stderr]) => return refuse(stderr),
        _ => Err(io::Error::other(format!("wrong arguments: {args:?}"))),
    };
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("fake-sidecar: {error}");
            ExitCode::from(2)
        }
    }
}

fn echo(args: &[String], output: &Path) -> io::Result<()> {
    fs::write(output, serde_json::to_vec(args)?)
}

fn print_args(args: &[String]) -> io::Result<()> {
    writeln!(io::stdout(), "{}", serde_json::to_string(args)?)
}

fn replay(stdout: &Path, stderr: &Path) -> io::Result<()> {
    io::stderr().write_all(&fs::read(stderr)?)?;
    let mut out = io::stdout().lock();
    for line in fs::read_to_string(stdout)?.lines() {
        writeln!(out, "{line}")?;
        if line.starts_with("progress=") {
            out.flush()?;
            thread::sleep(Duration::from_millis(5));
        }
    }
    out.flush()
}

fn refuse(stderr: &Path) -> ExitCode {
    match fs::read(stderr).and_then(|bytes| io::stderr().write_all(&bytes)) {
        Ok(()) => ExitCode::from(1),
        Err(error) => {
            eprintln!("fake-sidecar: {error}");
            ExitCode::from(2)
        }
    }
}

fn tree(heartbeat: &Path) -> io::Result<()> {
    Command::new(env::current_exe()?)
        .arg("beat")
        .arg(heartbeat)
        .spawn()?;
    loop {
        thread::sleep(Duration::from_secs(1));
    }
}

fn beat(heartbeat: &Path) -> io::Result<()> {
    for count in 0u64.. {
        fs::write(heartbeat, count.to_string())?;
        thread::sleep(Duration::from_millis(20));
    }
    Ok(())
}
