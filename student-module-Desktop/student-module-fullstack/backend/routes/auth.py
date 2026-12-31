from flask import Blueprint, request, jsonify
from werkzeug.security import generate_password_hash, check_password_hash
from models import get_db, serialize_student

auth_bp = Blueprint("auth", __name__, url_prefix="/api")


@auth_bp.route("/register", methods=["POST"])
def register():
    data = request.get_json() or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    reg_no = (data.get("regNo") or "").strip()

    if not email or not password or not reg_no:
        return jsonify({"error": "Registration number, email, and password are required."}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters."}), 400

    conn = get_db()
    cur = conn.cursor()

    if cur.execute("SELECT id FROM students WHERE LOWER(email) = ?", (email,)).fetchone():
        conn.close()
        return jsonify({"error": "This email ID is already registered. Please use a unique email."}), 409

    if cur.execute("SELECT id FROM students WHERE reg_number = ?", (reg_no,)).fetchone():
        conn.close()
        return jsonify({"error": "This registration number already exists."}), 409

    education = data.get("education") or []
    if not education:
        conn.close()
        return jsonify({"error": "Please add at least one educational qualification."}), 400

    try:
        cur.execute(
            """INSERT INTO students (
                reg_number, first_name, last_name, dob, location, phone, email,
                password_hash, approval_status, exp_type, exp_years, exp_summary,
                tech_skills, soft_skills, hobbies, interests, target_roles, preferred_locations
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                reg_no,
                (data.get("firstName") or "").strip(),
                (data.get("lastName") or "").strip(),
                data.get("dob") or "",
                (data.get("location") or "").strip(),
                (data.get("phone") or "").strip(),
                email,
                generate_password_hash(password),
                data.get("expType") or "Fresher",
                float(data.get("expYears") or 0),
                (data.get("expSummary") or "").strip(),
                ",".join(data.get("techSkills") or []),
                ",".join(data.get("softSkills") or []),
                ",".join(data.get("hobbies") or []),
                ",".join(data.get("interests") or []),
                (data.get("targetRoles") or "").strip(),
                (data.get("preferredLocations") or "").strip(),
            ),
        )
        sid = cur.lastrowid
        for ed in education:
            cur.execute(
                "INSERT INTO education (student_id, level, institution, year, score) VALUES (?, ?, ?, ?, ?)",
                (sid, ed.get("level"), ed.get("institution"), ed.get("year"), ed.get("score")),
            )
        conn.commit()
    except Exception as exc:
        conn.close()
        return jsonify({"error": str(exc)}), 400

    conn.close()
    return jsonify({
        "message": "Registration submitted successfully. Pending Admin Approval.",
        "email": email,
    }), 201


@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json() or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not email or not password:
        return jsonify({"error": "Email and password are required."}), 400

    conn = get_db()
    cur = conn.cursor()

    # Check Admin table first
    admin = cur.execute("SELECT * FROM admins WHERE LOWER(email) = ?", (email,)).fetchone()
    if admin and check_password_hash(admin["password_hash"], password):
        conn.close()
        return jsonify({
            "role": "admin",
            "user": {
                "id": admin["id"],
                "name": admin["name"],
                "email": admin["email"],
            },
        })

    # Otherwise check Student table
    student = cur.execute("SELECT * FROM students WHERE LOWER(email) = ?", (email,)).fetchone()
    if not student or not check_password_hash(student["password_hash"], password):
        conn.close()
        return jsonify({"error": "Invalid email ID or password."}), 401

    if student["approval_status"] == "Pending":
        conn.close()
        return jsonify({"error": "Your account is Pending Admin Approval. Please wait for admin verification."}), 403
    if student["approval_status"] == "Rejected":
        conn.close()
        return jsonify({"error": "Your registration was Rejected by the admin."}), 403

    edu_rows = cur.execute("SELECT * FROM education WHERE student_id = ?", (student["id"],)).fetchall()
    conn.close()

    return jsonify({
        "role": "student",
        "user": serialize_student(student, edu_rows),
    })
