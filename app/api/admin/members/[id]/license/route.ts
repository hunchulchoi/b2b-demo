import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { createDb } from "@/db";
import { members, accounts } from "@/db/schema";
import { requireRole } from "@/lib/rbac";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const admin = await requireRole("members");
  if (!admin) {
    return NextResponse.json({ error: "권한이 없습니다." }, { status: 403 });
  }

  const { id } = await params;
  const db = createDb();
  const mem = await db.query.members.findFirst({ where: eq(members.id, id) });
  if (!mem || !mem.accountId) {
    return NextResponse.json({ error: "회원 또는 거래처를 찾을 수 없습니다." }, { status: 404 });
  }

  const acc = await db.query.accounts.findFirst({ where: eq(accounts.id, mem.accountId) });
  if (!acc || !acc.businessLicenseUrl) {
    return NextResponse.json({ error: "첨부된 사업자등록증이 없습니다." }, { status: 404 });
  }

  const uploadDir = path.resolve(process.cwd(), process.env.UPLOAD_DIR ?? "data/uploads");
  const fullPath = path.resolve(process.cwd(), acc.businessLicenseUrl);

  // 상위 경로 탐색(Path Traversal) 방지
  if (!fullPath.startsWith(uploadDir)) {
    return NextResponse.json({ error: "유효하지 않은 파일 경로입니다." }, { status: 400 });
  }

  try {
    await stat(fullPath);
    const buffer = await readFile(fullPath);
    const ext = path.extname(fullPath).toLowerCase();
    const contentTypeMap: Record<string, string> = {
      ".pdf": "application/pdf",
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".webp": "image/webp",
      ".gif": "image/gif",
    };
    const contentType = contentTypeMap[ext] ?? "application/octet-stream";

    return new Response(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `inline; filename="business-license-${acc.businessNumber || "file"}${ext}"`,
        "Cache-Control": "private, no-cache",
      },
    });
  } catch {
    return NextResponse.json({ error: "파일을 읽을 수 없습니다." }, { status: 404 });
  }
}
