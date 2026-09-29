import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { createDb } from "@/db";
import { registerCompany, RegistrationError } from "@/lib/services/registration";

const UPLOAD_DIR = process.env.UPLOAD_DIR ?? "data/uploads";

export async function POST(req: NextRequest) {
  const form = await req.formData();
  const file = form.get("businessLicense");

  let businessLicenseUrl: string | null = null;
  if (file instanceof File && file.size > 0) {
    if (file.size > 10 * 1024 * 1024)
      return NextResponse.json({ error: "첨부파일은 10MB 이하" }, { status: 400 });
    const ext = path.extname(file.name).slice(0, 10) || ".bin";
    const fname = `${randomUUID()}${ext}`;
    const dir = path.join(process.cwd(), UPLOAD_DIR);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, fname), Buffer.from(await file.arrayBuffer()));
    businessLicenseUrl = `${UPLOAD_DIR}/${fname}`;
  }

  try {
    const r = await registerCompany(createDb(), {
      companyName: String(form.get("companyName") ?? ""),
      businessNumber: String(form.get("businessNumber") ?? ""),
      representative: String(form.get("representative") ?? ""),
      memberName: String(form.get("memberName") ?? ""),
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
      businessLicenseUrl,
    });
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    if (e instanceof RegistrationError)
      return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
