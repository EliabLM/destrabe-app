import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface StoredObject {
  body: Buffer;
  contentType: string | undefined;
}

export interface FakeBucket {
  url: string;
  objects: Map<string, StoredObject>;
  down: boolean;
  hanging: boolean;
  close(): Promise<void>;
}

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

export async function startFakeBucket(bucket: string): Promise<FakeBucket> {
  const fake: FakeBucket = {
    url: '',
    objects: new Map(),
    down: false,
    hanging: false,
    close: async () => {},
  };
  const server = createServer(async (req, res) => {
    const body = await readBody(req);
    if (fake.hanging) return;
    if (fake.down) {
      res.writeHead(503).end();
      return;
    }
    const path = decodeURIComponent(new URL(req.url!, 'http://x').pathname);
    const prefix = `/${bucket}/`;
    if (!path.startsWith(prefix)) {
      res.writeHead(404).end();
      return;
    }
    const key = path.slice(prefix.length);
    if (req.method === 'PUT') {
      fake.objects.set(key, {
        body,
        contentType: req.headers['content-type'],
      });
      res.writeHead(200, { ETag: '"fake"' }).end();
      return;
    }
    if (req.method === 'DELETE') {
      fake.objects.delete(key);
      res.writeHead(204).end();
      return;
    }
    const stored = fake.objects.get(key);
    if (!stored) {
      res
        .writeHead(404, { 'Content-Type': 'application/xml' })
        .end('<Error><Code>NoSuchKey</Code></Error>');
      return;
    }
    res
      .writeHead(200, {
        'Content-Type': stored.contentType ?? 'application/octet-stream',
        'Content-Length': stored.body.length,
      })
      .end(req.method === 'HEAD' ? undefined : stored.body);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  fake.url = `http://127.0.0.1:${port}`;
  fake.close = () =>
    new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
      server.closeAllConnections();
    });
  return fake;
}
