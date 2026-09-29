import { describe, it, expect } from "vitest";
import {
  hashPassword,
  verifyPassword,
  signSession,
  verifySession,
} from "@/lib/auth";

describe("비밀번호 해시", () => {
  it("해시→검증 라운드트립", () => {
    const h = hashPassword("secret-pw-1234");
    expect(h).toMatch(/^scrypt:/);
    expect(verifyPassword("secret-pw-1234", h)).toBe(true);
    expect(verifyPassword("wrong", h)).toBe(false);
  });

  it("같은 비밀번호도 salt가 달라 해시가 다르다", () => {
    expect(hashPassword("pw")).not.toBe(hashPassword("pw"));
  });
});

describe("세션 토큰", () => {
  const secret = "test-secret";

  it("서명→검증 라운드트립", () => {
    const token = signSession({ memberId: "m-1", role: "BUYER" }, secret, 3600);
    const payload = verifySession(token, secret);
    expect(payload?.memberId).toBe("m-1");
    expect(payload?.role).toBe("BUYER");
  });

  it("변조된 토큰 거부", () => {
    const token = signSession({ memberId: "m-1", role: "BUYER" }, secret, 3600);
    const tampered = token.slice(0, -2) + "xx";
    expect(verifySession(tampered, secret)).toBeNull();
    expect(verifySession(token, "other-secret")).toBeNull();
  });

  it("만료된 토큰 거부", () => {
    const token = signSession({ memberId: "m-1", role: "BUYER" }, secret, -10);
    expect(verifySession(token, secret)).toBeNull();
  });
});
