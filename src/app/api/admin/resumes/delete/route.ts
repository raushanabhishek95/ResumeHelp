import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { getSupabaseAdmin, RESUMES_BUCKET } from "@/lib/supabase/admin";
import { adminDeleteResumeSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session.authorized) {
    const status = session.reason === "forbidden" ? 403 : 401;
    return NextResponse.json({ error: "Unauthorized" }, { status });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const parsed = adminDeleteResumeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid deletion request." },
      { status: 400 }
    );
  }

  const { source, id, path } = parsed.data;
  const table = source === "order" ? "resume_orders" : "free_resume_checks";

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const { data: row, error: fetchError } = await supabaseAdmin
      .from(table)
      .select("id, resume_file_path, admin_notes")
      .eq("id", id)
      .single();

    if (fetchError || !row) {
      return NextResponse.json({ error: "Record not found." }, { status: 404 });
    }

    if (row.resume_file_path !== path) {
      return NextResponse.json(
        { error: "Storage path does not match the specified record." },
        { status: 400 }
      );
    }

    const { error: removeError } = await supabaseAdmin.storage
      .from(RESUMES_BUCKET)
      .remove([path]);

    if (removeError) {
      console.error("Admin storage delete error:", removeError);
      return NextResponse.json(
        { error: "Could not remove resume object from storage." },
        { status: 500 }
      );
    }

    const stamp = new Date().toISOString().slice(0, 10);
    const auditLine = `[Resume deleted from storage on ${stamp}]`;
    const nextNotes = row.admin_notes?.includes("[Resume deleted from storage")
      ? row.admin_notes
      : row.admin_notes
      ? `${row.admin_notes}\n${auditLine}`
      : auditLine;

    await supabaseAdmin
      .from(table)
      .update({ admin_notes: nextNotes })
      .eq("id", id);

    return NextResponse.json({
      deleted: true,
      path,
      admin_notes: nextNotes,
    });
  } catch (err) {
    console.error("Admin delete resume error:", err);
    return NextResponse.json(
      { error: "Could not delete resume file." },
      { status: 500 }
    );
  }
}
