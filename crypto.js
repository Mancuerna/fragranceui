(() => {
  "use strict";

  const STATUS_PATTERN =
    /(?:^|\n)\s*let\s+status\s*=\s*(\{\s*"ct"\s*:\s*"(?:\\.|[^"\\])*"\s*,\s*"iv"\s*:\s*"(?:\\.|[^"\\])*"\s*,\s*"s"\s*:\s*"(?:\\.|[^"\\])*"\s*\})\s*;/;
  const MD5_SHIFTS = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21
  ];
  const MD5_CONSTANTS = Array.from({ length: 64 }, (_value, index) =>
    Math.floor(Math.abs(Math.sin(index + 1)) * 0x100000000) >>> 0
  );
  const encoder = new TextEncoder();

  function extractStatusEnvelope(root = document) {
    for (const script of root.scripts) {
      if (script.src || !script.textContent.includes("let status")) {
        continue;
      }

      const match = script.textContent.match(STATUS_PATTERN);
      if (!match) {
        continue;
      }

      const envelope = JSON.parse(match[1]);
      if (isValidEnvelope(envelope)) {
        return envelope;
      }
    }

    return null;
  }

  async function decryptStatus(envelope, host = window.location.host) {
    if (!isValidEnvelope(envelope)) {
      throw new Error("Invalid Fragrantica status envelope");
    }

    const passphrase = derivePassphrase(host);
    const salt = decodeHex(envelope.s);
    const material = deriveKeyAndIv(encoder.encode(passphrase), salt);
    const keyBytes = material.slice(0, 32);
    const iv = material.slice(32, 48);
    const key = await crypto.subtle.importKey(
      "raw",
      keyBytes,
      { name: "AES-CBC" },
      false,
      ["decrypt"]
    );
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-CBC", iv },
      key,
      decodeBase64(envelope.ct)
    );
    const text = new TextDecoder("utf-8", { fatal: true }).decode(plaintext);
    return JSON.parse(text);
  }

  function derivePassphrase(host) {
    const reversed = host.split("").reverse().join("");
    let interleaved = "";
    for (let index = 0; index < host.length; index += 1) {
      interleaved += host[index] + reversed[index];
    }

    let mangled = "";
    for (let index = 0; index < interleaved.length; index += 1) {
      const mask = (7 * index + 13) & 127;
      mangled += String.fromCharCode(interleaved.charCodeAt(index) ^ mask);
    }

    const first = encodeHex(md5(encoder.encode(mangled)));
    const second = encodeHex(md5(encoder.encode(host + first.slice(0, 8))));
    return encodeHex(md5(encoder.encode(first + second)));
  }

  function deriveKeyAndIv(password, salt) {
    const output = [];
    let previous = new Uint8Array(0);

    while (output.length < 48) {
      previous = md5(concatBytes(previous, password, salt));
      output.push(...previous);
    }

    return Uint8Array.from(output.slice(0, 48));
  }

  function md5(input) {
    const length = input.length;
    const paddedLength = Math.ceil((length + 9) / 64) * 64;
    const bytes = new Uint8Array(paddedLength);
    bytes.set(input);
    bytes[length] = 0x80;

    const bitLength = BigInt(length) * 8n;
    for (let index = 0; index < 8; index += 1) {
      bytes[paddedLength - 8 + index] = Number((bitLength >> BigInt(index * 8)) & 0xffn);
    }

    let h0 = 0x67452301;
    let h1 = 0xefcdab89;
    let h2 = 0x98badcfe;
    let h3 = 0x10325476;
    const words = new Uint32Array(16);

    for (let offset = 0; offset < bytes.length; offset += 64) {
      for (let index = 0; index < 16; index += 1) {
        const start = offset + index * 4;
        words[index] =
          bytes[start] |
          (bytes[start + 1] << 8) |
          (bytes[start + 2] << 16) |
          (bytes[start + 3] << 24);
      }

      let a = h0;
      let b = h1;
      let c = h2;
      let d = h3;

      for (let index = 0; index < 64; index += 1) {
        let mixed;
        let wordIndex;
        if (index < 16) {
          mixed = (b & c) | (~b & d);
          wordIndex = index;
        } else if (index < 32) {
          mixed = (d & b) | (~d & c);
          wordIndex = (5 * index + 1) % 16;
        } else if (index < 48) {
          mixed = b ^ c ^ d;
          wordIndex = (3 * index + 5) % 16;
        } else {
          mixed = c ^ (b | ~d);
          wordIndex = (7 * index) % 16;
        }

        const sum = (a + mixed + MD5_CONSTANTS[index] + words[wordIndex]) >>> 0;
        const rotated =
          ((sum << MD5_SHIFTS[index]) | (sum >>> (32 - MD5_SHIFTS[index]))) >>> 0;
        const previousD = d;
        d = c;
        c = b;
        b = (b + rotated) >>> 0;
        a = previousD;
      }

      h0 = (h0 + a) >>> 0;
      h1 = (h1 + b) >>> 0;
      h2 = (h2 + c) >>> 0;
      h3 = (h3 + d) >>> 0;
    }

    const result = new Uint8Array(16);
    [h0, h1, h2, h3].forEach((word, wordIndex) => {
      for (let byteIndex = 0; byteIndex < 4; byteIndex += 1) {
        result[wordIndex * 4 + byteIndex] = (word >>> (byteIndex * 8)) & 0xff;
      }
    });
    return result;
  }

  function concatBytes(...arrays) {
    const result = new Uint8Array(
      arrays.reduce((length, array) => length + array.length, 0)
    );
    let offset = 0;
    arrays.forEach((array) => {
      result.set(array, offset);
      offset += array.length;
    });
    return result;
  }

  function decodeBase64(value) {
    const binary = atob(value);
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  }

  function decodeHex(value) {
    return Uint8Array.from(value.match(/.{2}/g), (pair) => Number.parseInt(pair, 16));
  }

  function encodeHex(value) {
    return [...value].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  function isValidEnvelope(value) {
    return Boolean(
      value &&
        typeof value.ct === "string" &&
        value.ct.length < 100000 &&
        /^[A-Za-z0-9+/]+={0,2}$/.test(value.ct) &&
        typeof value.iv === "string" &&
        /^[0-9a-f]{32}$/i.test(value.iv) &&
        typeof value.s === "string" &&
        /^[0-9a-f]{16}$/i.test(value.s)
    );
  }

  globalThis.FragranceUICrypto = Object.freeze({
    decryptStatus,
    extractStatusEnvelope
  });
})();
