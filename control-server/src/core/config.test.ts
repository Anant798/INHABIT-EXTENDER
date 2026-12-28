import test from "node:test";
import assert from "node:assert/strict";
import * as path from "path";
import { loadConfig, ConfigError } from "./config";

test("config: defaults when nothing is set", () => {
  const c = loadConfig({});
  assert.equal(c.port, 8787);
  assert.equal(c.streamPort, 8080);
  assert.equal(c.toolsDir, path.join(__dirname, "..", "..", "..", "tools"));
  assert.equal(c.python, path.join(c.toolsDir, "bin", "python", "python.exe"));
  assert.equal(c.piperBin, path.join(c.toolsDir, "bin", "piper", "piper", "piper.exe"));
  assert.equal(c.piperVoice, path.join(c.toolsDir, "models", "en_US-lessac-medium.onnx"));
  assert.equal(c.ffmpegBin, "ffmpeg");
  assert.equal(c.whisperBin, undefined);
  assert.equal(c.whisperModel, undefined);
  assert.equal(c.whisperNoSpeechThreshold, 0.5);
  assert.equal(c.logLevel, "info");
});

test("config: every variable overrides its default; tool paths follow INHABIT_TOOLS", () => {
  const c = loadConfig({
    PORT: "9000",
    STREAM_PORT: "9001",
    INHABIT_TOOLS: "/opt/tools",
    WHISPER_BIN: "/w",
    WHISPER_MODEL: "/m",
    FFMPEG_BIN: "/ff",
    LOG_LEVEL: "debug",
  });
  assert.deepEqual(
    [c.port, c.streamPort, c.toolsDir, c.whisperBin, c.whisperModel, c.ffmpegBin, c.logLevel],
    [9000, 9001, "/opt/tools", "/w", "/m", "/ff", "debug"],
  );
  assert.equal(c.python, path.join("/opt/tools", "bin", "python", "python.exe"));
  assert.equal(loadConfig({ INHABIT_PYTHON: "/py", PIPER_BIN: "/p", PIPER_VOICE: "/v" }).python, "/py");
  assert.equal(loadConfig({ WHISPER_NO_SPEECH_THOLD: "0.3" }).whisperNoSpeechThreshold, 0.3);
});

test("config: an empty variable counts as unset", () => {
  const c = loadConfig({ PORT: "", INHABIT_TOOLS: "", LOG_LEVEL: "" });
  assert.equal(c.port, 8787);
  assert.equal(c.toolsDir, path.join(__dirname, "..", "..", "..", "tools"));
  assert.equal(c.logLevel, "info");
});

test("config: silent under the test runner unless LOG_LEVEL says otherwise", () => {
  assert.equal(loadConfig({ NODE_TEST_CONTEXT: "child-v8" }).logLevel, "silent");
  assert.equal(loadConfig({ NODE_TEST_CONTEXT: "child-v8", LOG_LEVEL: "warn" }).logLevel, "warn");
});

test("config: template publishing accepts a per-install credential and keeps legacy names compatible",()=>{
  assert.deepEqual([loadConfig({INHABIT_CLOUD_API_URL:"https://cloud.example",INHABIT_DEVICE_TOKEN:"x".repeat(43)}).customerSyncUrl,loadConfig({INHABIT_CLOUD_API_URL:"https://cloud.example",INHABIT_DEVICE_TOKEN:"x".repeat(43)}).customerSyncDeviceToken],["https://cloud.example","x".repeat(43)]);
  assert.equal(loadConfig({INHABIT_CUSTOMER_SYNC_URL:"http://127.0.0.1:8788",INHABIT_CUSTOMER_SYNC_DEVICE_TOKEN:"x".repeat(43)}).customerSyncUrl,"http://127.0.0.1:8788");
  assert.throws(()=>loadConfig({INHABIT_CLOUD_API_URL:"https://cloud.example",INHABIT_DEVICE_TOKEN:"short"}),ConfigError);
});

test("config: bad values stop start-up, naming every one", () => {
  for (const bad of ["abc", "0", "70000", "80.5", "-1"]) {
    assert.throws(
      () => loadConfig({ PORT: bad }),
      (e: Error) => e instanceof ConfigError && e.message.includes(`PORT must be`) && e.message.includes(`"${bad}"`),
    );
  }
  for (const bad of ["x", "-0.1", "1.5"]) {
    assert.throws(
      () => loadConfig({ WHISPER_NO_SPEECH_THOLD: bad }),
      (e: Error) =>
        e instanceof ConfigError && e.message.includes("WHISPER_NO_SPEECH_THOLD must be a number from 0 to 1"),
    );
  }
  assert.throws(
    () => loadConfig({ STREAM_PORT: "x", LOG_LEVEL: "loud" }),
    (e: Error) => e instanceof ConfigError && e.message.includes("STREAM_PORT") && e.message.includes("LOG_LEVEL"),
  );
});
