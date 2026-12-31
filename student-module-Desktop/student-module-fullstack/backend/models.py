import sqlite3
import os
from werkzeug.security import generate_password_hash

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_NAME = os.path.join(BASE_DIR, "database.db")


def get_db():
    conn = sqlite3.connect(DB_NAME)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_db()
    cur = conn.cursor()

    # Admins table
    cur.execute("""
        CREATE TABLE IF NOT EXISTS admins (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL
        )
    """)

    # Students table
    cur.execute("""
        CREATE TABLE IF NOT EXISTS students (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            reg_number TEXT UNIQUE NOT NULL,
            first_name TEXT NOT NULL,
            last_name TEXT NOT NULL,
            dob TEXT,
            location TEXT,
            phone TEXT,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            approval_status TEXT DEFAULT 'Pending',
            exp_type TEXT DEFAULT 'Fresher',
            exp_years REAL DEFAULT 0,
            exp_summary TEXT DEFAULT '',
            tech_skills TEXT DEFAULT '',
            soft_skills TEXT DEFAULT '',
            hobbies TEXT DEFAULT '',
            interests TEXT DEFAULT '',
            target_roles TEXT DEFAULT '',
            preferred_locations TEXT DEFAULT '',
            resume_name TEXT,
            resume_size INTEGER,
            resume_uploaded_at TEXT
        )
    """)

    # Education table (supports multiple qualifications per student)
    cur.execute("""
        CREATE TABLE IF NOT EXISTS education (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id INTEGER NOT NULL,
            level TEXT NOT NULL,
            institution TEXT NOT NULL,
            year TEXT,
            score TEXT,
            FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE CASCADE
        )
    """)

    # Jobs table
    cur.execute("""
        CREATE TABLE IF NOT EXISTS jobs (
            id TEXT PRIMARY KEY,
            company TEXT NOT NULL,
            level TEXT,
            role TEXT NOT NULL,
            category TEXT NOT NULL,
            vacancy INTEGER DEFAULT 1,
            location TEXT,
            package TEXT,
            industry TEXT,
            department TEXT,
            employment_type TEXT,
            min_percentage REAL DEFAULT 0,
            posted_new INTEGER DEFAULT 0,
            must_have_skills TEXT,
            good_to_have_skills TEXT,
            description TEXT,
            responsibilities TEXT
        )
    """)

    # Applications table (UNIQUE prevents duplicate applications)
    cur.execute("""
        CREATE TABLE IF NOT EXISTS applications (
            id TEXT PRIMARY KEY,
            student_id INTEGER NOT NULL,
            job_id TEXT NOT NULL,
            relocate TEXT,
            worked_on TEXT,
            status TEXT DEFAULT 'Pending',
            applied_date TEXT,
            UNIQUE(student_id, job_id),
            FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE CASCADE,
            FOREIGN KEY (job_id) REFERENCES jobs (id) ON DELETE CASCADE
        )
    """)

    # Seed Admin Account: Rahul9096@gmail.com / Rahul9096
    admin_email = "rahul9096@gmail.com"
    if not cur.execute("SELECT id FROM admins WHERE LOWER(email) = ?", (admin_email,)).fetchone():
        cur.execute(
            "INSERT INTO admins (name, email, password_hash) VALUES (?, ?, ?)",
            ("Rahul Admin", "Rahul9096@gmail.com", generate_password_hash("Rahul9096")),
        )

    # Seed Demo Student Account: rahul@student.edu / pass123
    demo_email = "rahul@student.edu"
    if not cur.execute("SELECT id FROM students WHERE LOWER(email) = ?", (demo_email,)).fetchone():
        cur.execute(
            """INSERT INTO students (
                reg_number, first_name, last_name, dob, location, phone, email,
                password_hash, approval_status, exp_type, exp_years, exp_summary,
                tech_skills, soft_skills, hobbies, interests, target_roles,
                preferred_locations, resume_name, resume_size, resume_uploaded_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                "REG2026-001", "Rahul", "Sharma", "2003-05-14", "Pune, Maharashtra",
                "+91 9876543210", demo_email, generate_password_hash("pass123"),
                "Approved", "Fresher", 0, "",
                "JavaScript,HTML,CSS,SQL,Python,React",
                "Communication,Teamwork,Problem Solving",
                "Chess,Cricket", "Web Development,Cloud Computing",
                "Software Engineer, Frontend Developer", "Pune, Bengaluru, Remote",
                "Rahul_Sharma_Resume.pdf", 428120, "2026-12-10",
            ),
        )
        sid = cur.lastrowid
        cur.executemany(
            "INSERT INTO education (student_id, level, institution, year, score) VALUES (?, ?, ?, ?, ?)",
            [
                (sid, "10th", "St. Xavier High School", "2019", "89%"),
                (sid, "12th", "Fergusson Junior College", "2021", "84%"),
                (sid, "Graduation", "Pimpri Chinchwad College of Engineering", "2025", "8.4 CGPA"),
            ],
        )

    # Seed Jobs
    if cur.execute("SELECT COUNT(*) FROM jobs").fetchone()[0] == 0:
        seed_jobs = [
            (
                "JOB-101", "NovaTech Systems", "Product MNC", "Junior Software Engineer",
                "Fresher", 8, "Pune / Hybrid", "₹6.5 LPA", "IT Services & SaaS",
                "Engineering", "Full-Time", 60, 1,
                "JavaScript,HTML,CSS,SQL", "React,Git,REST APIs",
                "Join our core web platform team to build responsive customer-facing applications.",
                "Develop modular frontend components.|Write unit tests and join code reviews.|Optimize page load times."
            ),
            (
                "JOB-102", "CloudOrbit Analytics", "Mid-Size Tech", "Associate Data Analyst",
                "Fresher", 5, "Bengaluru", "₹5.8 LPA", "Data & Analytics",
                "Business Intelligence", "Full-Time", 65, 1,
                "SQL,Python,Excel", "Power BI,Statistics,Tableau",
                "Analyze operational datasets to uncover actionable insights for enterprise clients.",
                "Clean and validate datasets using SQL and Python.|Design executive dashboards.|Improve data pipelines."
            ),
            (
                "JOB-103", "PixelCraft Studios", "High-Growth Startup", "UI/UX Frontend Intern",
                "Fresher", 3, "Remote", "₹30,000 / mo", "Digital Design",
                "Product Design", "Internship", 55, 0,
                "Figma,HTML,CSS", "Tailwind CSS,JavaScript",
                "Craft clean SaaS interfaces, interactive prototypes, and reusable component libraries.",
                "Translate wireframes into responsive prototypes.|Conduct usability reviews.|Maintain design tokens."
            ),
            (
                "JOB-201", "FinEdge Solutions", "Enterprise FinTech", "Full Stack Developer",
                "Experienced", 4, "Pune / Mumbai", "₹12.5 LPA", "Financial Technology",
                "Platform Engineering", "Full-Time", 60, 1,
                "React,Node.js,SQL,REST APIs", "TypeScript,Docker,AWS",
                "Own end-to-end delivery of secure payment dashboard modules and backend microservices.",
                "Architect full-stack features across React and Node.js.|Ensure API security.|Mentor junior engineers."
            ),
            (
                "JOB-202", "Stratos Cloud Corp", "Global MNC", "Backend Engineer (Python)",
                "Experienced", 2, "Hyderabad / Hybrid", "₹14.0 LPA", "Cloud Infrastructure",
                "Core Services", "Full-Time", 65, 0,
                "Python,SQL,REST APIs", "FastAPI,Redis,Kubernetes",
                "Design resilient distributed services powering automated cloud resource orchestration.",
                "Build high-throughput Python APIs.|Optimize complex SQL queries.|Improve service reliability."
            ),
        ]
        cur.executemany(
            """INSERT INTO jobs (
                id, company, level, role, category, vacancy, location, package,
                industry, department, employment_type, min_percentage, posted_new,
                must_have_skills, good_to_have_skills, description, responsibilities
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            seed_jobs,
        )

    conn.commit()
    conn.close()


def parse_score_to_percentage(score_str):
    """Convert scores like '84%', '8.4 CGPA', or '78' into a numeric percentage."""
    if not score_str:
        return None
    text = str(score_str).strip().upper()
    num_str = ""
    for ch in text:
        if ch.isdigit() or ch == ".":
            num_str += ch
        elif num_str:
            break
    if not num_str:
        return None
    try:
        val = float(num_str)
    except ValueError:
        return None
    if "CGPA" in text or (0 < val <= 10 and "%" not in text):
        return round(val * 9.5, 2)
    return val


def serialize_student(row, education_rows):
    return {
        "id": row["id"],
        "regNo": row["reg_number"],
        "firstName": row["first_name"],
        "lastName": row["last_name"],
        "dob": row["dob"] or "",
        "location": row["location"] or "",
        "phone": row["phone"] or "",
        "email": row["email"],
        "approvalStatus": row["approval_status"],
        "expType": row["exp_type"] or "Fresher",
        "expYears": row["exp_years"] or 0,
        "expSummary": row["exp_summary"] or "",
        "techSkills": [s.strip() for s in (row["tech_skills"] or "").split(",") if s.strip()],
        "softSkills": [s.strip() for s in (row["soft_skills"] or "").split(",") if s.strip()],
        "hobbies": [s.strip() for s in (row["hobbies"] or "").split(",") if s.strip()],
        "interests": [s.strip() for s in (row["interests"] or "").split(",") if s.strip()],
        "targetRoles": row["target_roles"] or "",
        "preferredLocations": row["preferred_locations"] or "",
        "resume": (
            {
                "name": row["resume_name"],
                "size": row["resume_size"] or 0,
                "uploadedAt": row["resume_uploaded_at"] or "",
            }
            if row["resume_name"]
            else None
        ),
        "education": [
            {
                "level": e["level"],
                "institution": e["institution"],
                "year": e["year"] or "",
                "score": e["score"] or "",
            }
            for e in education_rows
        ],
    }
