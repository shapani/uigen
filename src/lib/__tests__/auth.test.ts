// @vitest-environment node
import { describe, test, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { SignJWT } from "jose";

vi.mock("server-only", () => ({}));

const mockGet = vi.fn();
const mockSet = vi.fn();
const mockDelete = vi.fn();

vi.mock("next/headers", () => ({
  cookies: vi.fn(() =>
    Promise.resolve({ get: mockGet, set: mockSet, delete: mockDelete })
  ),
}));

import { createSession, getSession, deleteSession, verifySession } from "@/lib/auth";

const JWT_SECRET = new TextEncoder().encode("development-secret-key");
const COOKIE_NAME = "auth-token";

async function signToken(payload: object, expiresAt = "7d") {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime(expiresAt)
    .setIssuedAt()
    .sign(JWT_SECRET);
}

async function signExpiredToken(payload: object) {
  return new SignJWT({ ...payload, exp: Math.floor(Date.now() / 1000) - 100 })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .sign(JWT_SECRET);
}

async function signWithWrongSecret(payload: object) {
  const wrongSecret = new TextEncoder().encode("wrong-secret-key");
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("7d")
    .setIssuedAt()
    .sign(wrongSecret);
}

describe("createSession", () => {
  beforeEach(() => vi.clearAllMocks());

  // --- cookie attributes ---

  test("sets an httpOnly cookie named auth-token", async () => {
    await createSession("user-1", "a@b.com");

    expect(mockSet).toHaveBeenCalledOnce();
    const [name, , options] = mockSet.mock.calls[0];
    expect(name).toBe(COOKIE_NAME);
    expect(options.httpOnly).toBe(true);
    expect(options.sameSite).toBe("lax");
    expect(options.path).toBe("/");
  });

  test("cookie token is a compact JWT (three dot-separated parts)", async () => {
    await createSession("user-1", "a@b.com");
    const [, token] = mockSet.mock.calls[0];
    expect(token.split(".")).toHaveLength(3);
  });

  test("cookie expires approximately 7 days from now", async () => {
    const before = Date.now();
    await createSession("user-1", "a@b.com");
    const after = Date.now();

    const [, , options] = mockSet.mock.calls[0];
    const sevenDays = 7 * 24 * 60 * 60 * 1000;
    expect(options.expires.getTime()).toBeGreaterThanOrEqual(before + sevenDays - 1000);
    expect(options.expires.getTime()).toBeLessThanOrEqual(after + sevenDays + 1000);
  });

  test("secure flag is false outside production", async () => {
    await createSession("user-1", "a@b.com");
    const [, , options] = mockSet.mock.calls[0];
    expect(options.secure).toBe(false);
  });

  test("secure flag is true in production", async () => {
    const original = process.env.NODE_ENV;
    (process.env as Record<string, string>).NODE_ENV = "production";

    await createSession("user-1", "a@b.com");
    const [, , options] = mockSet.mock.calls[0];
    expect(options.secure).toBe(true);

    (process.env as Record<string, string>).NODE_ENV = original;
  });

  // --- JWT payload ---

  test("token encodes the correct userId and email", async () => {
    await createSession("user-1", "a@b.com");

    const [, token] = mockSet.mock.calls[0];
    const { jwtVerify } = await import("jose");
    const { payload } = await jwtVerify(token, JWT_SECRET);

    expect(payload.userId).toBe("user-1");
    expect(payload.email).toBe("a@b.com");
  });

  test("token uses HS256 algorithm", async () => {
    await createSession("user-1", "a@b.com");

    const [, token] = mockSet.mock.calls[0];
    const header = JSON.parse(Buffer.from(token.split(".")[0], "base64url").toString());
    expect(header.alg).toBe("HS256");
  });

  test("token has iat (issued-at) claim", async () => {
    const before = Math.floor(Date.now() / 1000);
    await createSession("user-1", "a@b.com");
    const after = Math.floor(Date.now() / 1000);

    const [, token] = mockSet.mock.calls[0];
    const { jwtVerify } = await import("jose");
    const { payload } = await jwtVerify(token, JWT_SECRET);

    expect(payload.iat).toBeGreaterThanOrEqual(before);
    expect(payload.iat).toBeLessThanOrEqual(after);
  });

  test("token exp claim matches cookie expiry", async () => {
    await createSession("user-1", "a@b.com");

    const [, token, options] = mockSet.mock.calls[0];
    const { jwtVerify } = await import("jose");
    const { payload } = await jwtVerify(token, JWT_SECRET);

    const cookieExpirySeconds = Math.floor(options.expires.getTime() / 1000);
    expect(payload.exp).toBeCloseTo(cookieExpirySeconds, -1);
  });

  test("token payload includes the expiresAt field", async () => {
    await createSession("user-1", "a@b.com");

    const [, token] = mockSet.mock.calls[0];
    const { jwtVerify } = await import("jose");
    const { payload } = await jwtVerify(token, JWT_SECRET);

    expect(payload.expiresAt).toBeDefined();
  });

  // --- distinct inputs produce distinct tokens ---

  test("different users produce different tokens", async () => {
    await createSession("user-1", "a@b.com");
    const [, token1] = mockSet.mock.calls[0];

    vi.clearAllMocks();

    await createSession("user-2", "b@c.com");
    const [, token2] = mockSet.mock.calls[0];

    expect(token1).not.toBe(token2);
  });

  // --- repeated calls ---

  test("each call sets the cookie exactly once", async () => {
    await createSession("user-1", "a@b.com");
    expect(mockSet).toHaveBeenCalledOnce();
  });

  test("consecutive calls each write a new cookie", async () => {
    await createSession("user-1", "a@b.com");
    await createSession("user-2", "b@c.com");

    expect(mockSet).toHaveBeenCalledTimes(2);

    const [, token1] = mockSet.mock.calls[0];
    const [, token2] = mockSet.mock.calls[1];
    expect(token1).not.toBe(token2);
  });
});

describe("getSession", () => {
  beforeEach(() => vi.clearAllMocks());

  test("returns null when cookie is absent", async () => {
    mockGet.mockReturnValue(undefined);
    expect(await getSession()).toBeNull();
  });

  test("returns session payload for a valid token", async () => {
    const token = await signToken({ userId: "u1", email: "x@y.com" });
    mockGet.mockReturnValue({ value: token });

    const session = await getSession();
    expect(session?.userId).toBe("u1");
    expect(session?.email).toBe("x@y.com");
  });

  test("returns null for an expired token", async () => {
    const token = await signExpiredToken({ userId: "u1", email: "x@y.com" });
    mockGet.mockReturnValue({ value: token });

    expect(await getSession()).toBeNull();
  });

  test("returns null for a malformed token", async () => {
    mockGet.mockReturnValue({ value: "not.a.jwt" });
    expect(await getSession()).toBeNull();
  });

  test("returns null for a tampered signature", async () => {
    const token = await signToken({ userId: "u1", email: "x@y.com" });
    mockGet.mockReturnValue({ value: token.slice(0, -5) + "XXXXX" });

    expect(await getSession()).toBeNull();
  });

  test("returns null for a token signed with a different secret", async () => {
    const token = await signWithWrongSecret({ userId: "u1", email: "x@y.com" });
    mockGet.mockReturnValue({ value: token });

    expect(await getSession()).toBeNull();
  });

  test("returns null when cookie value is an empty string", async () => {
    mockGet.mockReturnValue({ value: "" });

    expect(await getSession()).toBeNull();
  });
});

describe("deleteSession", () => {
  beforeEach(() => vi.clearAllMocks());

  test("deletes the auth-token cookie", async () => {
    await deleteSession();
    expect(mockDelete).toHaveBeenCalledWith(COOKIE_NAME);
  });

  test("can be called when no session exists without throwing", async () => {
    await expect(deleteSession()).resolves.toBeUndefined();
    expect(mockDelete).toHaveBeenCalledWith(COOKIE_NAME);
  });

  test("calling multiple times deletes the cookie each time", async () => {
    await deleteSession();
    await deleteSession();
    expect(mockDelete).toHaveBeenCalledTimes(2);
    expect(mockDelete).toHaveBeenNthCalledWith(1, COOKIE_NAME);
    expect(mockDelete).toHaveBeenNthCalledWith(2, COOKIE_NAME);
  });
});

describe("verifySession", () => {
  function makeRequest(token?: string): NextRequest {
    const headers = new Headers();
    if (token) headers.set("cookie", `${COOKIE_NAME}=${token}`);
    return new NextRequest("http://localhost/api/test", { headers });
  }

  test("returns null when cookie is absent", async () => {
    expect(await verifySession(makeRequest())).toBeNull();
  });

  test("returns session payload for a valid token", async () => {
    const token = await signToken({ userId: "u2", email: "y@z.com" });
    const session = await verifySession(makeRequest(token));

    expect(session?.userId).toBe("u2");
    expect(session?.email).toBe("y@z.com");
  });

  test("returns null for an expired token", async () => {
    const token = await signExpiredToken({ userId: "u2", email: "y@z.com" });
    expect(await verifySession(makeRequest(token))).toBeNull();
  });

  test("returns null for a malformed token", async () => {
    expect(await verifySession(makeRequest("bad-token"))).toBeNull();
  });

  test("returns null for a tampered signature", async () => {
    const token = await signToken({ userId: "u2", email: "y@z.com" });
    expect(await verifySession(makeRequest(token.slice(0, -5) + "YYYYY"))).toBeNull();
  });

  test("returns null for a token signed with a different secret", async () => {
    const token = await signWithWrongSecret({ userId: "u2", email: "y@z.com" });
    expect(await verifySession(makeRequest(token))).toBeNull();
  });

  test("reads the auth-token cookie when multiple cookies are present", async () => {
    const token = await signToken({ userId: "u3", email: "z@a.com" });
    const headers = new Headers();
    headers.set("cookie", `other-cookie=other-value; ${COOKIE_NAME}=${token}; another=123`);
    const request = new NextRequest("http://localhost/api/test", { headers });

    const session = await verifySession(request);
    expect(session?.userId).toBe("u3");
    expect(session?.email).toBe("z@a.com");
  });
});
