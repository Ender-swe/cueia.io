import { generate } from "selfsigned";

// Ephemeral loopback identity for tests only.
export async function testIdentity() {
  const { cert, private: key } = await generate(
    [{ name: "commonName", value: "localhost" }],
    {
      extensions: [
        { name: "subjectAltName", altNames: [{ type: 7, ip: "127.0.0.1" }] },
      ],
    },
  );
  return { cert: Buffer.from(cert), key: Buffer.from(key) };
}
