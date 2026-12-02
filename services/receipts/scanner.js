import net from "node:net";

/**
 * Malware scanning. The built-in scanner always runs (EICAR test signature —
 * structural PDF/image checks happen in file-validation.js). With
 * MALWARE_SCANNER=clamav the file is also streamed to clamd (INSTREAM).
 * Scanner errors fail closed: the upload is rejected.
 *
 * @returns {Promise<{ engine: string, result: "CLEAN"|"INFECTED"|"ERROR", detail: string|null }>}
 */

const EICAR = Buffer.from(
  "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*",
  "latin1",
);

function builtinScan(buffer) {
  if (buffer.includes(EICAR)) return { result: "INFECTED", detail: "EICAR-Test-Signature" };
  return { result: "CLEAN", detail: null };
}

const CHUNK = 64 * 1024;

/** Streams `buffer` to clamd using the INSTREAM protocol. */
export function clamdScan(buffer, { host, port, timeoutMs = 30_000 }) {
  return new Promise((resolve) => {
    let response = "";
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(value);
    };
    const socket = net.connect({ host, port }, () => {
      socket.write("zINSTREAM\0");
      for (let offset = 0; offset < buffer.length; offset += CHUNK) {
        const chunk = buffer.subarray(offset, offset + CHUNK);
        const size = Buffer.alloc(4);
        size.writeUInt32BE(chunk.length);
        socket.write(size);
        socket.write(chunk);
      }
      socket.write(Buffer.alloc(4)); // zero-length chunk terminates the stream
    });
    socket.setTimeout(timeoutMs, () => done({ result: "ERROR", detail: "clamd timed out" }));
    socket.on("data", (d) => (response += d.toString("utf8")));
    socket.on("error", (e) =>
      done({ result: "ERROR", detail: `clamd unavailable (${e.code ?? e.message})` }),
    );
    socket.on("end", () => {
      const text = response.replace(/\0/g, "").trim();
      if (/:\s*OK$/.test(text)) done({ result: "CLEAN", detail: null });
      else if (/FOUND$/.test(text))
        done({
          result: "INFECTED",
          detail: text.replace(/^stream:\s*/, "").replace(/\s*FOUND$/, ""),
        });
      else done({ result: "ERROR", detail: text || "empty clamd response" });
    });
  });
}

export async function scanFile(buffer, { scanner, clamav }) {
  const builtin = builtinScan(buffer);
  if (builtin.result !== "CLEAN" || scanner !== "clamav") {
    return { engine: scanner === "clamav" ? "builtin+clamav" : "builtin", ...builtin };
  }
  const clam = await clamdScan(buffer, clamav);
  return { engine: "builtin+clamav", ...clam };
}
