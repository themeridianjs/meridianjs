import { describe, it, expect, vi, beforeEach } from "vitest"
import jwt from "jsonwebtoken"
import { authenticateJWT } from "./middleware.js"

const TEST_SECRET = "test-jwt-secret-for-unit-tests"

function buildMocks(overrides: Partial<{ authorization: string | undefined }> = {}) {
  const authorization =
    "authorization" in overrides ? overrides.authorization : undefined

  const req: any = {
    headers: {
      ...(authorization !== undefined ? { authorization } : {}),
    },
    scope: {
      resolve: vi.fn((key: string) => {
        if (key === "config") {
          return { projectConfig: { jwtSecret: TEST_SECRET } }
        }
        if (key === "userModuleService") {
          return { isSessionValid: async (jti: string) => jti !== "revoked" }
        }
        throw new Error(`Unknown container key: ${key}`)
      }),
    },
  }

  const res: any = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  }

  const next = vi.fn()
  return { req, res, next }
}

function signToken(payload: object, secret = TEST_SECRET, options?: jwt.SignOptions) {
  return jwt.sign({ jti: "session-1", ...payload }, secret, options)
}

/** authenticateJWT finishes asynchronously (session lookup). */
const settle = () => new Promise((r) => setTimeout(r, 0))

describe("authenticateJWT()", async () => {
  it("populates req.user and calls next() for a valid Bearer token", async () => {
    const token = signToken({ sub: "user-123", roles: ["member"], workspaceId: "ws-1" })
    const { req, res, next } = buildMocks({ authorization: `Bearer ${token}` })

    authenticateJWT(req, res, next)
    await settle()

    expect(next).toHaveBeenCalledOnce()
    expect(req.user).toMatchObject({ id: "user-123", roles: ["member"], workspaceId: "ws-1" })
    expect(res.status).not.toHaveBeenCalled()
  })

  it("defaults roles to [] when not in token payload", async () => {
    const token = signToken({ sub: "user-456" })
    const { req, res, next } = buildMocks({ authorization: `Bearer ${token}` })

    authenticateJWT(req, res, next)
    await settle()

    expect(next).toHaveBeenCalledOnce()
    expect(req.user.roles).toEqual([])
  })

  it("responds 401 when Authorization header is missing", async () => {
    const { req, res, next } = buildMocks({ authorization: undefined })

    authenticateJWT(req, res, next)
    await settle()

    expect(next).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(401)
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ error: expect.objectContaining({ message: expect.stringContaining("Bearer") }) })
    )
  })

  it("responds 401 when Authorization header lacks 'Bearer ' prefix", async () => {
    const token = signToken({ sub: "user-789" })
    const { req, res, next } = buildMocks({ authorization: `Token ${token}` })

    authenticateJWT(req, res, next)
    await settle()

    expect(next).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(401)
  })

  it("responds 401 for an expired token", async () => {
    const token = signToken({ sub: "user-expired" }, TEST_SECRET, { expiresIn: -1 })
    const { req, res, next } = buildMocks({ authorization: `Bearer ${token}` })

    authenticateJWT(req, res, next)
    await settle()

    expect(next).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(401)
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ error: expect.objectContaining({ message: "Invalid or expired token" }) })
    )
  })

  it("responds 401 for a malformed token", async () => {
    const { req, res, next } = buildMocks({ authorization: "Bearer this.is.not.valid" })

    authenticateJWT(req, res, next)
    await settle()

    expect(next).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(401)
  })

  it("responds 401 for a token signed with a different secret", async () => {
    const token = signToken({ sub: "user-bad-sig" }, "wrong-secret")
    const { req, res, next } = buildMocks({ authorization: `Bearer ${token}` })

    authenticateJWT(req, res, next)
    await settle()

    expect(next).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(401)
  })

  it("responds 401 for a token without a session id (jti)", async () => {
    const token = jwt.sign({ sub: "user-1", roles: ["super-admin"] }, TEST_SECRET)
    const { req, res, next } = buildMocks({ authorization: `Bearer ${token}` })
    authenticateJWT(req, res, next)
    await settle()
    expect(next).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(401)
  })

  it("responds 401 for a password-reset token", async () => {
    const token = signToken({ sub: "user-1", purpose: "password_reset" })
    const { req, res, next } = buildMocks({ authorization: `Bearer ${token}` })
    authenticateJWT(req, res, next)
    await settle()
    expect(next).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(401)
  })

  it("responds 401 for a revoked session", async () => {
    const token = signToken({ sub: "user-1", jti: "revoked" })
    const { req, res, next } = buildMocks({ authorization: `Bearer ${token}` })
    authenticateJWT(req, res, next)
    await settle()
    expect(next).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(401)
  })
})
