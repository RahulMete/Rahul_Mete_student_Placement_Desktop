import os
import random
from datetime import date
from flask import Blueprint, request, jsonify
from werkzeug.utils import secure_filename
from models import get_db, serialize_student, parse_score_to_percentage

student_bp = Blueprint("student", __name__, url_prefix="/api")

UPLOAD_FOLDER = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "uploads")
ALLOWED_EXTENSIONS = {"pdf", "doc", "docx"}
MAX_RESUME_BYTES = 2 * 1024 * 1024  # 2 MB


@student_bp.route("/profile/<int:student_id>", methods=["GET"])
def get_profile(student_id):
    conn = get_db()
    row = conn.execute("SELECT * FROM students WHERE id = ?", (student_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({"error": "Student not found."}), 404
    edu_rows = conn.execute("SELECT * FROM education WHERE student_id = ?", (student_id,)).fetchall()
    conn.close()
    return jsonify({"student": serialize_student(row, edu_rows)})


@student_bp.route("/profile/<int:student_id>", methods=["PUT"])
def update_profile(student_id):
    data = request.get_json() or {}
    conn = get_db()
    cur = conn.cursor()

    if not cur.execute("SELECT id FROM students WHERE id = ?", (student_id,)).fetchone():
        conn.close()
        return jsonify({"error": "Student not found."}), 404

    cur.execute(
        """UPDATE students SET
            first_name = ?, last_name = ?, phone = ?, location = ?,
            exp_type = ?, exp_years = ?, exp_summary = ?,
            tech_skills = ?, soft_skills = ?, hobbies = ?, interests = ?,
            target_roles = ?, preferred_locations = ?
        WHERE id = ?""",
        (
            (data.get("firstName") or "").strip(),
            (data.get("lastName") or "").strip(),
            (data.get("phone") or "").strip(),
            (data.get("location") or "").strip(),
            data.get("expType") or "Fresher",
            float(data.get("expYears") or 0),
            (data.get("expSummary") or "").strip(),
            ",".join(data.get("techSkills") or []),
            ",".join(data.get("softSkills") or []),
            ",".join(data.get("hobbies") or []),
            ",".join(data.get("interests") or []),
            (data.get("targetRoles") or "").strip(),
            (data.get("preferredLocations") or "").strip(),
            student_id,
        ),
    )

    if "education" in data:
        cur.execute("DELETE FROM education WHERE student_id = ?", (student_id,))
        for ed in data.get("education") or []:
            cur.execute(
                "INSERT INTO education (student_id, level, institution, year, score) VALUES (?, ?, ?, ?, ?)",
                (student_id, ed.get("level"), ed.get("institution"), ed.get("year"), ed.get("score")),
            )

    conn.commit()
    row = cur.execute("SELECT * FROM students WHERE id = ?", (student_id,)).fetchone()
    edu_rows = cur.execute("SELECT * FROM education WHERE student_id = ?", (student_id,)).fetchall()
    conn.close()
    return jsonify({"message": "Profile updated.", "student": serialize_student(row, edu_rows)})


@student_bp.route("/profile/<int:student_id>/resume", methods=["POST"])
def upload_resume(student_id):
    if "resume" not in request.files:
        return jsonify({"error": "No file provided."}), 400
    file = request.files["resume"]
    if not file.filename:
        return jsonify({"error": "Empty filename."}), 400

    ext = file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""
    if ext not in ALLOWED_EXTENSIONS:
        return jsonify({"error": f"Invalid file type (.{ext}). Only PDF, DOC, or DOCX allowed."}), 400

    file.seek(0, os.SEEK_END)
    size = file.tell()
    file.seek(0)
    if size > MAX_RESUME_BYTES:
        return jsonify({"error": "File is too large. Maximum allowed size is 2 MB."}), 400

    os.makedirs(UPLOAD_FOLDER, exist_ok=True)
    safe_name = f"student_{student_id}_{secure_filename(file.filename)}"
    file.save(os.path.join(UPLOAD_FOLDER, safe_name))
    today = date.today().isoformat()

    conn = get_db()
    conn.execute(
        "UPDATE students SET resume_name = ?, resume_size = ?, resume_uploaded_at = ? WHERE id = ?",
        (file.filename, size, today, student_id),
    )
    conn.commit()
    conn.close()

    return jsonify({
        "message": "Resume validated and uploaded.",
        "resume": {"name": file.filename, "size": size, "uploadedAt": today},
    })


@student_bp.route("/jobs", methods=["GET"])
def list_jobs():
    conn = get_db()
    rows = conn.execute("SELECT * FROM jobs ORDER BY posted_new DESC, id ASC").fetchall()
    conn.close()
    jobs = [
        {
            "id": r["id"],
            "company": r["company"],
            "level": r["level"],
            "role": r["role"],
            "category": r["category"],
            "vacancy": r["vacancy"],
            "location": r["location"],
            "package": r["package"],
            "industry": r["industry"],
            "department": r["department"],
            "employmentType": r["employment_type"],
            "minPercentage": r["min_percentage"],
            "postedNew": bool(r["posted_new"]),
            "mustHaveSkills": [s for s in (r["must_have_skills"] or "").split(",") if s],
            "goodToHaveSkills": [s for s in (r["good_to_have_skills"] or "").split(",") if s],
            "description": r["description"],
            "responsibilities": [s for s in (r["responsibilities"] or "").split("|") if s],
        }
        for r in rows
    ]
    return jsonify({"jobs": jobs})


@student_bp.route("/applications/<int:student_id>", methods=["GET"])
def student_applications(student_id):
    conn = get_db()
    rows = conn.execute(
        """SELECT a.id, a.job_id, a.relocate, a.worked_on, a.status, a.applied_date,
                  j.role AS job_role, j.company
           FROM applications a
           JOIN jobs j ON a.job_id = j.id
           WHERE a.student_id = ?
           ORDER BY a.applied_date DESC, a.id DESC""",
        (student_id,),
    ).fetchall()
    conn.close()
    return jsonify({
        "applications": [
            {
                "id": r["id"],
                "jobId": r["job_id"],
                "jobRole": r["job_role"],
                "company": r["company"],
                "relocate": r["relocate"],
                "workedOn": r["worked_on"],
                "status": r["status"],
                "appliedDate": r["applied_date"],
            }
            for r in rows
        ]
    })


@student_bp.route("/apply", methods=["POST"])
def apply_job():
    data = request.get_json() or {}
    student_id = data.get("studentId")
    job_id = data.get("jobId")
    relocate = data.get("relocate") or "Yes"
    worked_on = (data.get("workedOn") or "").strip()

    if not student_id or not job_id:
        return jsonify({"error": "studentId and jobId are required."}), 400

    conn = get_db()
    cur = conn.cursor()

    student = cur.execute("SELECT * FROM students WHERE id = ?", (student_id,)).fetchone()
    job = cur.execute("SELECT * FROM jobs WHERE id = ?", (job_id,)).fetchone()
    if not student or not job:
        conn.close()
        return jsonify({"error": "Student or job not found."}), 404

    # Eligibility Checks
    if student["approval_status"] != "Approved":
        conn.close()
        return jsonify({"error": "Your student account is not approved by Admin yet."}), 403
    if not student["resume_name"]:
        conn.close()
        return jsonify({"error": "Please upload a validated resume in Edit Profile before applying."}), 400
    if job["category"] == "Experienced" and student["exp_type"] != "Experienced":
        conn.close()
        return jsonify({"error": "This position requires Experienced candidates."}), 400

    # Academic minPercentage check
    edu_rows = cur.execute("SELECT score FROM education WHERE student_id = ?", (student_id,)).fetchall()
    scores = [parse_score_to_percentage(e["score"]) for e in edu_rows]
    valid_scores = [s for s in scores if s is not None]
    best_score = max(valid_scores) if valid_scores else None
    if best_score is not None and best_score < job["min_percentage"]:
        conn.close()
        return jsonify({
            "error": f"Academic eligibility not met: requires {job['min_percentage']}%, your highest score is {best_score}%."
        }), 400

    # Duplicate application check
    if cur.execute(
        "SELECT id FROM applications WHERE student_id = ? AND job_id = ?",
        (student_id, job_id),
    ).fetchone():
        conn.close()
        return jsonify({"error": f"You have already applied to {job_id}. Duplicate applications are prevented."}), 409

    app_id = f"APP-{random.randint(1000, 9999)}"
    today = date.today().isoformat()
    cur.execute(
        """INSERT INTO applications (id, student_id, job_id, relocate, worked_on, status, applied_date)
           VALUES (?, ?, ?, ?, ?, 'Pending', ?)""",
        (app_id, student_id, job_id, relocate, worked_on, today),
    )
    conn.commit()
    conn.close()

    return jsonify({
        "message": "Application submitted successfully!",
        "application": {
            "id": app_id,
            "jobId": job_id,
            "jobRole": job["role"],
            "company": job["company"],
            "relocate": relocate,
            "workedOn": worked_on,
            "status": "Pending",
            "appliedDate": today,
        },
    }), 201
