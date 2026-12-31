from flask import Blueprint, request, jsonify
from models import get_db, serialize_student

admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")


@admin_bp.route("/students", methods=["GET"])
def list_students():
    conn = get_db()
    rows = conn.execute("SELECT * FROM students ORDER BY id DESC").fetchall()
    result = []
    for r in rows:
        edu = conn.execute("SELECT * FROM education WHERE student_id = ?", (r["id"],)).fetchall()
        result.append(serialize_student(r, edu))
    conn.close()
    return jsonify({"students": result})


@admin_bp.route("/students/<int:student_id>/status", methods=["PATCH"])
def update_student_status(student_id):
    data = request.get_json() or {}
    status = data.get("status")
    if status not in {"Approved", "Pending", "Rejected"}:
        return jsonify({"error": "Invalid status. Use Approved, Pending, or Rejected."}), 400

    conn = get_db()
    cur = conn.cursor()
    cur.execute("UPDATE students SET approval_status = ? WHERE id = ?", (status, student_id))
    conn.commit()
    conn.close()
    return jsonify({"message": f"Student marked as {status}."})


@admin_bp.route("/applications", methods=["GET"])
def list_applications():
    conn = get_db()
    rows = conn.execute(
        """SELECT a.id, a.job_id, a.relocate, a.worked_on, a.status, a.applied_date,
                  j.role AS job_role, j.company,
                  s.first_name, s.last_name, s.email AS student_email, s.reg_number
           FROM applications a
           JOIN jobs j ON a.job_id = j.id
           JOIN students s ON a.student_id = s.id
           ORDER BY a.applied_date DESC, a.id DESC"""
    ).fetchall()
    conn.close()
    return jsonify({
        "applications": [
            {
                "id": r["id"],
                "jobId": r["job_id"],
                "jobRole": r["job_role"],
                "company": r["company"],
                "studentName": f"{r['first_name']} {r['last_name']}",
                "studentEmail": r["student_email"],
                "regNo": r["reg_number"],
                "relocate": r["relocate"],
                "workedOn": r["worked_on"],
                "status": r["status"],
                "appliedDate": r["applied_date"],
            }
            for r in rows
        ]
    })


@admin_bp.route("/applications/<string:app_id>/status", methods=["PATCH"])
def update_application_status(app_id):
    data = request.get_json() or {}
    status = data.get("status")
    if status not in {"Pending", "Reviewing", "Selected", "Rejected"}:
        return jsonify({"error": "Invalid status."}), 400

    conn = get_db()
    conn.execute("UPDATE applications SET status = ? WHERE id = ?", (status, app_id))
    conn.commit()
    conn.close()
    return jsonify({"message": f"Application {app_id} updated to {status}."})
