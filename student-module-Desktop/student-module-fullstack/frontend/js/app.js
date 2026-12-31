const API_BASE = "https://rahul-mete-student-placement-desktop.onrender.com/api";
const SESSION_KEY = "ch_fullstack_session_v2";

let session = JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); // { role: 'student'|'admin', user: {...} }
let jobsCache = [];
let appsCache = [];
let currentView = "dashboard";
let currentJobTab = "Fresher";

function saveSession() {
  if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else localStorage.removeItem(SESSION_KEY);
}

function showToast(message, type = "info") {
  const container = document.getElementById("toast-container");
  const colors = {
    success: "bg-emerald-600 text-white",
    error: "bg-red-600 text-white",
    warning: "bg-amber-500 text-slate-900",
    info: "bg-slate-900 text-white"
  };
  const el = document.createElement("div");
  el.className = `pointer-events-auto px-4 py-3 rounded-xl shadow-lg text-sm font-medium fade-in ${colors[type] || colors.info}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

function parseList(str) {
  return (str || "").split(",").map(s => s.trim()).filter(Boolean);
}

function parseScoreToPercentage(scoreStr) {
  if (!scoreStr) return null;
  const text = String(scoreStr).trim().toUpperCase();
  const match = text.match(/\d+(\.\d+)?/);
  if (!match) return null;
  const val = parseFloat(match[0]);
  if (text.includes("CGPA") || (val > 0 && val <= 10 && !text.includes("%"))) {
    return Math.round(val * 9.5 * 100) / 100;
  }
  return val;
}

function getBestAcademicPercentage(user) {
  const scores = (user.education || []).map(e => parseScoreToPercentage(e.score)).filter(v => v !== null);
  return scores.length ? Math.max(...scores) : null;
}

function calculateProfileCompletion(user) {
  if (!user) return 0;
  const checks = [
    !!user.regNo, !!user.firstName, !!user.lastName, !!user.dob,
    !!user.location, !!user.phone,
    user.education?.length > 0, user.techSkills?.length > 0,
    user.softSkills?.length > 0, user.hobbies?.length > 0,
    user.interests?.length > 0, !!user.targetRoles,
    !!user.preferredLocations, !!user.resume
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

// =========================================================
// AUTHENTICATION
// =========================================================
function switchAuthTab(tab) {
  const isLogin = tab === "login";
  document.getElementById("tab-login").className = isLogin
    ? "flex-1 py-2 text-sm font-semibold rounded-lg transition bg-white text-slate-900 shadow-sm"
    : "flex-1 py-2 text-sm font-semibold rounded-lg transition text-slate-600 hover:text-slate-900";
  document.getElementById("tab-register").className = !isLogin
    ? "flex-1 py-2 text-sm font-semibold rounded-lg transition bg-white text-slate-900 shadow-sm"
    : "flex-1 py-2 text-sm font-semibold rounded-lg transition text-slate-600 hover:text-slate-900";
  document.getElementById("login-form-container").classList.toggle("hidden", !isLogin);
  document.getElementById("register-form-container").classList.toggle("hidden", isLogin);
}

function fillLogin(role) {
  if (role === "admin") {
    document.getElementById("login-email").value = "Rahul9096@gmail.com";
    document.getElementById("login-password").value = "Rahul9096";
  } else {
    document.getElementById("login-email").value = "rahul@student.edu";
    document.getElementById("login-password").value = "pass123";
  }
}

function addEducationRow(containerId, data = { level: "10th", institution: "", year: "", score: "" }) {
  const container = document.getElementById(containerId);
  const row = document.createElement("div");
  row.className = "edu-row grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 items-center";
  row.innerHTML = `
    <select class="edu-level sm:col-span-3 px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium outline-none">
      ${["10th", "12th", "Graduation", "Post Graduation", "Other"].map(l => `<option ${data.level === l ? "selected" : ""}>${l}</option>`).join("")}
    </select>
    <input class="edu-inst sm:col-span-4 px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none" placeholder="School / College" value="${data.institution}" required />
    <input class="edu-year sm:col-span-2 px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none" placeholder="Year" value="${data.year}" required />
    <input class="edu-score sm:col-span-2 px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none" placeholder="% / CGPA" value="${data.score}" required />
    <button type="button" onclick="this.parentElement.remove()" class="sm:col-span-1 text-red-500 hover:bg-red-50 p-1.5 rounded-lg text-xs font-bold">✕</button>
  `;
  container.appendChild(row);
}

function toggleExpDetails(prefix) {
  const name = prefix === "reg" ? "expType" : "editExpType";
  const val = document.querySelector(`input[name="${name}"]:checked`).value;
  document.getElementById(`${prefix}-exp-details`).classList.toggle("hidden", val !== "Experienced");
}

async function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;
  const errBox = document.getElementById("login-error");
  errBox.classList.add("hidden");

  try {
    const res = await fetch(`${API_BASE}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Login failed.");
    session = data;
    saveSession();
    showToast(`Welcome, ${data.role === "admin" ? "Admin" : data.user.firstName}!`, "success");
    await bootSession();
  } catch (err) {
    errBox.textContent = err.message === "Failed to fetch"
      ? "Cannot connect to backend API. Please run: python backend/app.py"
      : err.message;
    errBox.classList.remove("hidden");
  }
}

async function handleRegister(e) {
  e.preventDefault();
  const form = e.target;
  const errBox = document.getElementById("register-error");
  const okBox = document.getElementById("register-success");
  errBox.classList.add("hidden");
  okBox.classList.add("hidden");

  const education = Array.from(document.querySelectorAll("#reg-edu-container .edu-row")).map(r => ({
    level: r.querySelector(".edu-level").value,
    institution: r.querySelector(".edu-inst").value.trim(),
    year: r.querySelector(".edu-year").value.trim(),
    score: r.querySelector(".edu-score").value.trim()
  })).filter(r => r.institution);

  const payload = {
    regNo: form.regNo.value.trim(),
    dob: form.dob.value,
    firstName: form.firstName.value.trim(),
    lastName: form.lastName.value.trim(),
    location: form.location.value.trim(),
    phone: form.phone.value.trim(),
    email: form.email.value.trim().toLowerCase(),
    password: form.password.value,
    expType: form.expType.value,
    expYears: form.expType.value === "Experienced" ? parseFloat(form.expYears.value || 1) : 0,
    expSummary: form.expType.value === "Experienced" ? form.expSummary.value.trim() : "",
    education,
    techSkills: parseList(form.techSkills.value),
    softSkills: parseList(form.softSkills.value),
    hobbies: parseList(form.hobbies.value),
    interests: parseList(form.interests.value),
    targetRoles: form.targetRoles.value.trim(),
    preferredLocations: form.preferredLocations.value.trim()
  };

  try {
    const res = await fetch(`${API_BASE}/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Registration failed.");
    okBox.textContent = "Registration submitted! Status: Pending Admin Approval. Log in as Admin (Rahul9096@gmail.com) to approve.";
    okBox.classList.remove("hidden");
    form.reset();
    document.getElementById("reg-edu-container").innerHTML = "";
    addEducationRow("reg-edu-container", { level: "Graduation", institution: "", year: "", score: "" });
    showToast("Registration sent for Admin approval!", "success");
  } catch (err) {
    errBox.textContent = err.message === "Failed to fetch"
      ? "Cannot connect to backend API. Please run: python backend/app.py"
      : err.message;
    errBox.classList.remove("hidden");
  }
}

function handleLogout() {
  session = null;
  saveSession();
  document.getElementById("app-view").classList.add("hidden");
  document.getElementById("admin-view").classList.add("hidden");
  document.getElementById("auth-view").classList.remove("hidden");
  showToast("Logged out successfully.", "info");
}

// =========================================================
// SESSION BOOT
// =========================================================
async function bootSession() {
  if (!session) {
    document.getElementById("auth-view").classList.remove("hidden");
    document.getElementById("app-view").classList.add("hidden");
    document.getElementById("admin-view").classList.add("hidden");
    return;
  }

  document.getElementById("auth-view").classList.add("hidden");
  if (session.role === "admin") {
    document.getElementById("app-view").classList.add("hidden");
    document.getElementById("admin-view").classList.remove("hidden");
    document.getElementById("admin-email-display").textContent = session.user.email;
    await renderAdminDashboard();
  } else {
    document.getElementById("admin-view").classList.add("hidden");
    document.getElementById("app-view").classList.remove("hidden");
    await refreshStudentData();
    renderStudentShell();
  }
}

async function refreshStudentData() {
  const sid = session.user.id;
  const [profRes, jobsRes, appsRes] = await Promise.all([
    fetch(`${API_BASE}/profile/${sid}`),
    fetch(`${API_BASE}/jobs`),
    fetch(`${API_BASE}/applications/${sid}`)
  ]);
  if (profRes.ok) {
    session.user = (await profRes.json()).student;
    saveSession();
  }
  if (jobsRes.ok) jobsCache = (await jobsRes.json()).jobs;
  if (appsRes.ok) appsCache = (await appsRes.json()).applications;
}

// =========================================================
// STUDENT PORTAL
// =========================================================
function toggleMobileSidebar() {
  document.getElementById("sidebar").classList.toggle("-translate-x-full");
  document.getElementById("sidebar-overlay").classList.toggle("hidden");
}

function navigate(view) {
  currentView = view;
  document.getElementById("sidebar").classList.add("-translate-x-full");
  document.getElementById("sidebar-overlay").classList.add("hidden");
  renderMainView();
}

function renderStudentShell() {
  const user = session.user;
  document.getElementById("topbar-user-name").textContent = `${user.firstName} ${user.lastName}`;
  document.getElementById("topbar-user-reg").textContent = user.regNo;
  document.getElementById("topbar-avatar").textContent = `${user.firstName[0] || ""}${user.lastName[0] || ""}`.toUpperCase();
  const badge = document.getElementById("topbar-approval-badge");
  badge.className = "hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200";
  badge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> ${user.approvalStatus}`;
  renderMainView();
}

function renderMainView() {
  const titles = {
    dashboard: "Dashboard",
    profile: "Student Profile",
    "edit-profile": "Edit Profile & Resume",
    jobs: "Job Openings",
    applications: "Application Status",
    "new-positions": "Check New Positions"
  };
  document.getElementById("topbar-title").textContent = titles[currentView] || "Dashboard";
  document.querySelectorAll(".nav-btn").forEach(btn => {
    btn.className = btn.dataset.view === currentView
      ? "nav-btn w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition bg-brand-50 text-brand-700"
      : "nav-btn w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition text-slate-600 hover:bg-slate-100 hover:text-slate-900";
  });

  const main = document.getElementById("main-content");
  if (currentView === "dashboard") main.innerHTML = getDashboardHTML();
  if (currentView === "profile") main.innerHTML = getProfileHTML();
  if (currentView === "edit-profile") {
    main.innerHTML = getEditProfileHTML();
    const box = document.getElementById("edit-edu-container");
    (session.user.education || []).forEach(ed => addEducationRow("edit-edu-container", ed));
  }
  if (currentView === "jobs") main.innerHTML = getJobsHTML(false);
  if (currentView === "new-positions") main.innerHTML = getJobsHTML(true);
  if (currentView === "applications") main.innerHTML = getApplicationsHTML();
}

function getStatusBadge(status) {
  const map = {
    Reviewing: "bg-blue-50 text-blue-700 border-blue-200",
    Selected: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Rejected: "bg-red-50 text-red-700 border-red-200",
    Pending: "bg-amber-50 text-amber-700 border-amber-200"
  };
  return `<span class="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${map[status] || map.Pending}">${status}</span>`;
}

function getDashboardHTML() {
  const u = session.user;
  const pct = calculateProfileCompletion(u);
  const newJobs = jobsCache.filter(j => j.postedNew);
  return `
    <div class="space-y-6 fade-in">
      <div class="bg-gradient-to-r from-brand-600 to-indigo-600 rounded-2xl p-6 text-white shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-xl sm:text-2xl font-bold">Hello, ${u.firstName} ${u.lastName}!</h1>
          <p class="text-blue-100 text-sm mt-1">${u.expType} · Target: <strong class="text-white">${u.targetRoles || "Open roles"}</strong></p>
        </div>
        <div class="flex gap-2">
          <button onclick="navigate('edit-profile')" class="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold border border-white/20">Update Profile</button>
          <button onclick="navigate('jobs')" class="px-4 py-2 rounded-xl bg-white text-brand-700 hover:bg-blue-50 text-xs font-semibold shadow-sm">Browse Jobs</button>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div onclick="navigate('profile')" class="bg-white rounded-2xl border border-slate-200 p-6 cursor-pointer hover:border-brand-300 transition">
          <span class="text-xs font-bold uppercase text-slate-400">Profile Completion</span>
          <div class="text-3xl font-extrabold text-slate-900 my-2">${pct}%</div>
          <div class="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden"><div class="h-full bg-brand-600" style="width:${pct}%"></div></div>
        </div>
        <div onclick="navigate('jobs')" class="bg-white rounded-2xl border border-slate-200 p-6 cursor-pointer hover:border-brand-300 transition">
          <span class="text-xs font-bold uppercase text-slate-400">Job Openings</span>
          <div class="text-3xl font-extrabold text-slate-900 my-2">${jobsCache.length}</div>
          <p class="text-xs text-emerald-600 font-semibold">${newJobs.length} new positions</p>
        </div>
        <div onclick="navigate('applications')" class="bg-white rounded-2xl border border-slate-200 p-6 cursor-pointer hover:border-brand-300 transition">
          <span class="text-xs font-bold uppercase text-slate-400">Companies Applied</span>
          <div class="text-3xl font-extrabold text-slate-900 my-2">${appsCache.length}</div>
          <p class="text-xs text-slate-500">Live status from SQLite DB</p>
        </div>
      </div>

      <div class="bg-white rounded-2xl border border-slate-200 p-6">
        <h3 class="font-bold text-slate-900 mb-3">Recent Applications</h3>
        ${appsCache.length ? appsCache.slice(0, 4).map(a => `
          <div class="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100 mb-2">
            <div><div class="text-sm font-semibold">${a.jobRole}</div><div class="text-xs text-slate-500">${a.company} · ${a.jobId}</div></div>
            ${getStatusBadge(a.status)}
          </div>
        `).join("") : `<p class="text-sm text-slate-400">No applications yet.</p>`}
      </div>
    </div>
  `;
}

function getProfileHTML() {
  const u = session.user;
  const best = getBestAcademicPercentage(u);
  return `
    <div class="max-w-4xl space-y-6 fade-in">
      <div class="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 class="text-xl font-bold text-slate-900">${u.firstName} ${u.lastName}</h2>
          <p class="text-sm text-slate-500">${u.regNo} · ${u.email} · ${u.location}</p>
          <p class="text-xs text-brand-700 font-semibold mt-1">Highest Academic Score (for eligibility): ${best !== null ? best + "%" : "N/A"}</p>
        </div>
        <button onclick="navigate('edit-profile')" class="px-4 py-2 rounded-xl bg-brand-600 text-white text-sm font-semibold">Edit Profile</button>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-6">
        <h3 class="text-sm font-bold mb-3">Resume</h3>
        <p class="text-sm">${u.resume ? `<strong class="text-emerald-700">${u.resume.name}</strong> (${(u.resume.size / 1024).toFixed(1)} KB)` : "No resume uploaded."}</p>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-6">
        <h3 class="text-sm font-bold mb-3">Education</h3>
        <table class="w-full text-sm text-left">
          <thead class="text-xs uppercase text-slate-400 border-b"><tr><th class="pb-2">Level</th><th class="pb-2">Institution</th><th class="pb-2">Year</th><th class="pb-2">Score</th></tr></thead>
          <tbody>${(u.education || []).map(e => `<tr class="border-b border-slate-100"><td class="py-2 font-semibold">${e.level}</td><td class="py-2">${e.institution}</td><td class="py-2">${e.year}</td><td class="py-2 font-semibold text-brand-700">${e.score}</td></tr>`).join("")}</tbody>
        </table>
      </div>
    </div>
  `;
}

function getEditProfileHTML() {
  const u = session.user;
  return `
    <div class="max-w-4xl space-y-6 fade-in">
      <div class="bg-white rounded-2xl border border-slate-200 p-6">
        <h3 class="font-bold text-slate-900 mb-1">Resume Upload (.pdf, .doc, .docx — Max 2 MB)</h3>
        <div id="resume-error" class="hidden my-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs"></div>
        <div class="flex items-center gap-4 mt-3">
          <label class="cursor-pointer px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold">
            Upload Resume
            <input type="file" class="hidden" accept=".pdf,.doc,.docx" onchange="handleResumeUpload(event)" />
          </label>
          <span class="text-xs text-slate-600">${u.resume ? `Current: ${u.resume.name}` : "None uploaded"}</span>
        </div>
      </div>

      <form onsubmit="handleSaveProfile(event)" class="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <h3 class="font-bold text-slate-900">Update Details</h3>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <input name="firstName" value="${u.firstName}" required placeholder="First Name" class="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input name="lastName" value="${u.lastName}" required placeholder="Last Name" class="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input name="phone" value="${u.phone}" required placeholder="Phone" class="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input name="location" value="${u.location}" required placeholder="Location" class="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input name="techSkills" value="${(u.techSkills || []).join(", ")}" placeholder="Technical Skills" class="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input name="softSkills" value="${(u.softSkills || []).join(", ")}" placeholder="Soft Skills" class="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input name="hobbies" value="${(u.hobbies || []).join(", ")}" placeholder="Hobbies" class="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input name="interests" value="${(u.interests || []).join(", ")}" placeholder="Interests" class="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input name="targetRoles" value="${u.targetRoles || ""}" placeholder="Target Roles" class="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input name="preferredLocations" value="${u.preferredLocations || ""}" placeholder="Preferred Locations" class="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
        </div>
        <div class="flex gap-3">
          <label class="text-sm"><input type="radio" name="editExpType" value="Fresher" ${u.expType === "Fresher" ? "checked" : ""} onchange="toggleExpDetails('edit')" /> Fresher</label>
          <label class="text-sm"><input type="radio" name="editExpType" value="Experienced" ${u.expType === "Experienced" ? "checked" : ""} onchange="toggleExpDetails('edit')" /> Experienced</label>
        </div>
        <div id="edit-exp-details" class="${u.expType === "Experienced" ? "" : "hidden"} grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input name="expYears" type="number" step="0.5" value="${u.expYears || ""}" placeholder="Years" class="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input name="expSummary" value="${u.expSummary || ""}" placeholder="Summary" class="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-300 text-sm" />
        </div>
        <div>
          <div class="flex justify-between mb-2"><span class="text-xs font-bold">Education</span><button type="button" onclick="addEducationRow('edit-edu-container')" class="text-xs text-brand-600 font-semibold">+ Add Row</button></div>
          <div id="edit-edu-container" class="space-y-2"></div>
        </div>
        <button type="submit" class="px-6 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold">Save Changes</button>
      </form>
    </div>
  `;
}

async function handleResumeUpload(e) {
  const file = e.target.files[0];
  const errBox = document.getElementById("resume-error");
  errBox.classList.add("hidden");
  if (!file) return;

  const formData = new FormData();
  formData.append("resume", file);
  const res = await fetch(`${API_BASE}/profile/${session.user.id}/resume`, { method: "POST", body: formData });
  const data = await res.json();
  if (!res.ok) {
    errBox.textContent = data.error || "Upload failed.";
    errBox.classList.remove("hidden");
    e.target.value = "";
    return;
  }
  session.user.resume = data.resume;
  saveSession();
  showToast("Resume validated and saved on server!", "success");
  renderMainView();
}

async function handleSaveProfile(e) {
  e.preventDefault();
  const form = e.target;
  const education = Array.from(document.querySelectorAll("#edit-edu-container .edu-row")).map(r => ({
    level: r.querySelector(".edu-level").value,
    institution: r.querySelector(".edu-inst").value.trim(),
    year: r.querySelector(".edu-year").value.trim(),
    score: r.querySelector(".edu-score").value.trim()
  })).filter(r => r.institution);

  const payload = {
    firstName: form.firstName.value.trim(),
    lastName: form.lastName.value.trim(),
    phone: form.phone.value.trim(),
    location: form.location.value.trim(),
    techSkills: parseList(form.techSkills.value),
    softSkills: parseList(form.softSkills.value),
    hobbies: parseList(form.hobbies.value),
    interests: parseList(form.interests.value),
    targetRoles: form.targetRoles.value.trim(),
    preferredLocations: form.preferredLocations.value.trim(),
    expType: form.editExpType.value,
    expYears: form.editExpType.value === "Experienced" ? parseFloat(form.expYears.value || 1) : 0,
    expSummary: form.editExpType.value === "Experienced" ? form.expSummary.value.trim() : "",
    education
  };

  const res = await fetch(`${API_BASE}/profile/${session.user.id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.error || "Update failed", "error");
  session.user = data.student;
  saveSession();
  showToast("Profile updated in database!", "success");
  renderStudentShell();
}

function setJobTab(tab) {
  currentJobTab = tab;
  renderMainView();
}

function getJobsHTML(onlyNew) {
  const list = jobsCache.filter(j => (onlyNew ? j.postedNew : j.category === currentJobTab));
  return `
    <div class="space-y-6 fade-in">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 class="text-xl font-bold">${onlyNew ? "Check New Positions" : "Job Openings"}</h2>
        ${!onlyNew ? `
          <div class="flex bg-slate-200/70 p-1 rounded-xl">
            <button onclick="setJobTab('Fresher')" class="px-4 py-2 text-xs font-semibold rounded-lg ${currentJobTab === "Fresher" ? "bg-white shadow-sm" : "text-slate-600"}">Not Experienced (Fresher)</button>
            <button onclick="setJobTab('Experienced')" class="px-4 py-2 text-xs font-semibold rounded-lg ${currentJobTab === "Experienced" ? "bg-white shadow-sm" : "text-slate-600"}">Experienced</button>
          </div>
        ` : ""}
      </div>
      <div class="grid grid-cols-1 xl:grid-cols-2 gap-5">
        ${list.map(job => {
          const applied = appsCache.some(a => a.jobId === job.id);
          return `
            <div class="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between">
              <div>
                <div class="flex justify-between gap-3 mb-2">
                  <div>
                    <span class="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100">${job.id}</span>
                    <h3 class="text-lg font-bold mt-1">${job.role}</h3>
                    <p class="text-sm text-slate-500">${job.company} · ${job.location}</p>
                  </div>
                  <div class="text-right"><div class="font-extrabold text-brand-700">${job.package}</div><div class="text-[11px] text-slate-400">${job.vacancy} vacancies</div></div>
                </div>
                <p class="text-xs text-slate-500 mb-4">Min academic score: <strong>${job.minPercentage}%</strong></p>
              </div>
              <button onclick="openJobModal('${job.id}')" class="px-4 py-2 rounded-xl text-xs font-semibold ${applied ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-brand-600 text-white"}">
                ${applied ? "✓ Applied — View" : "View Details & Apply"}
              </button>
            </div>
          `;
        }).join("")}
      </div>
    </div>
  `;
}

function checkEligibility(user, job) {
  const reasons = [];
  if (user.approvalStatus !== "Approved") reasons.push("Account is not approved by Admin yet.");
  if (!user.resume) reasons.push("Upload a validated resume in Edit Profile before applying.");
  if (job.category === "Experienced" && user.expType !== "Experienced") reasons.push("This role requires Experienced candidates.");

  // Enforce academic minPercentage
  const bestPct = getBestAcademicPercentage(user);
  if (bestPct !== null && bestPct < job.minPercentage) {
    reasons.push(`Academic score below cutoff: requires ${job.minPercentage}%, your highest score is ${bestPct}%.`);
  }

  if (appsCache.some(a => a.jobId === job.id)) {
    return { eligible: false, duplicate: true, reasons: [`Already applied to ${job.id} (Duplicate prevented).`] };
  }
  return { eligible: reasons.length === 0, duplicate: false, reasons };
}

function openJobModal(jobId) {
  const job = jobsCache.find(j => j.id === jobId);
  const check = checkEligibility(session.user, job);
  const modal = document.getElementById("job-modal");
  document.getElementById("job-modal-content").innerHTML = `
    <div class="p-6 border-b border-slate-200 flex justify-between bg-slate-50">
      <div>
        <h3 class="text-xl font-bold">${job.role} (${job.id})</h3>
        <p class="text-sm text-slate-500">${job.company} · ${job.package} · Min Score: ${job.minPercentage}%</p>
      </div>
      <button onclick="closeJobModal()" class="text-slate-500 text-xl">✕</button>
    </div>
    <div class="p-6 overflow-y-auto space-y-4">
      <p class="text-sm text-slate-700">${job.description}</p>
      ${!check.eligible ? `
        <div class="p-4 rounded-xl border ${check.duplicate ? "bg-blue-50 border-blue-200 text-blue-800" : "bg-red-50 border-red-200 text-red-700"} text-sm">
          <div class="font-bold mb-1">${check.duplicate ? "Duplicate Application Prevented" : "Not Eligible to Apply"}</div>
          <ul class="list-disc pl-5 text-xs">${check.reasons.map(r => `<li>${r}</li>`).join("")}</ul>
        </div>
      ` : `
        <form onsubmit="handleApplySubmit(event, '${job.id}')" class="space-y-4">
          <div class="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 p-3 rounded-xl">✓ Eligible! Answer the questions to apply.</div>
          <div>
            <label class="block text-xs font-semibold mb-1">Are you ready to relocate?</label>
            <select name="relocate" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"><option>Yes</option><option>No</option></select>
          </div>
          <div>
            <label class="block text-xs font-semibold mb-1">What have you worked on?</label>
            <textarea name="workedOn" required rows="3" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"></textarea>
          </div>
          <button type="submit" class="w-full py-3 rounded-xl bg-brand-600 text-white font-semibold text-sm">Apply Now</button>
        </form>
      `}
    </div>
  `;
  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

function closeJobModal() {
  const modal = document.getElementById("job-modal");
  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

async function handleApplySubmit(e, jobId) {
  e.preventDefault();
  const form = e.target;
  const res = await fetch(`${API_BASE}/apply`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      studentId: session.user.id,
      jobId,
      relocate: form.relocate.value,
      workedOn: form.workedOn.value.trim()
    })
  });
  const data = await res.json();
  closeJobModal();
  if (!res.ok) return showToast(data.error || "Application failed.", "error");

  appsCache.unshift(data.application);
  showToast(`Applied to ${jobId}!`, "success");
  navigate("applications");
}

function getApplicationsHTML() {
  return `
    <div class="bg-white rounded-2xl border border-slate-200 overflow-hidden fade-in">
      <table class="w-full text-left text-sm">
        <thead class="bg-slate-50 text-xs uppercase text-slate-400 border-b">
          <tr><th class="px-5 py-3">Job Code</th><th class="px-5 py-3">Role & Company</th><th class="px-5 py-3">Applied</th><th class="px-5 py-3">Relocate</th><th class="px-5 py-3">Status</th></tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          ${appsCache.length ? appsCache.map(a => `
            <tr>
              <td class="px-5 py-3 font-mono text-xs font-bold">${a.jobId}</td>
              <td class="px-5 py-3"><div class="font-semibold">${a.jobRole}</div><div class="text-xs text-slate-500">${a.company}</div></td>
              <td class="px-5 py-3 text-xs">${a.appliedDate}</td>
              <td class="px-5 py-3 text-xs">${a.relocate}</td>
              <td class="px-5 py-3">${getStatusBadge(a.status)}</td>
            </tr>
          `).join("") : `<tr><td colspan="5" class="p-8 text-center text-slate-400">No applications yet.</td></tr>`}
        </tbody>
      </table>
    </div>
  `;
}

// =========================================================
// ADMIN DASHBOARD (Rahul9096@gmail.com / Rahul9096)
// =========================================================
async function renderAdminDashboard() {
  const [stRes, apRes] = await Promise.all([
    fetch(`${API_BASE}/admin/students`),
    fetch(`${API_BASE}/admin/applications`)
  ]);
  const students = stRes.ok ? (await stRes.json()).students : [];
  const apps = apRes.ok ? (await apRes.json()).applications : [];

  const main = document.getElementById("admin-main-content");
  main.innerHTML = `
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div class="bg-white rounded-2xl border border-slate-200 p-5">
        <div class="text-xs uppercase font-bold text-slate-400">Total Students</div>
        <div class="text-3xl font-extrabold mt-1">${students.length}</div>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-5">
        <div class="text-xs uppercase font-bold text-slate-400">Pending Approvals</div>
        <div class="text-3xl font-extrabold text-amber-600 mt-1">${students.filter(s => s.approvalStatus === "Pending").length}</div>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-5">
        <div class="text-xs uppercase font-bold text-slate-400">Total Applications</div>
        <div class="text-3xl font-extrabold text-brand-700 mt-1">${apps.length}</div>
      </div>
    </div>

    <div class="bg-white rounded-2xl border border-slate-200 p-6">
      <h3 class="font-bold text-lg mb-4">Student Approval Queue</h3>
      <div class="overflow-x-auto">
        <table class="w-full text-left text-sm">
          <thead class="text-xs uppercase text-slate-400 border-b"><tr><th class="pb-2">Student</th><th class="pb-2">Reg No</th><th class="pb-2">Experience</th><th class="pb-2">Status</th><th class="pb-2">Action</th></tr></thead>
          <tbody class="divide-y divide-slate-100">
            ${students.map(s => `
              <tr>
                <td class="py-3"><div class="font-semibold">${s.firstName} ${s.lastName}</div><div class="text-xs text-slate-500">${s.email}</div></td>
                <td class="py-3 text-xs font-mono">${s.regNo}</td>
                <td class="py-3 text-xs">${s.expType}</td>
                <td class="py-3">${getStatusBadge(s.approvalStatus === "Approved" ? "Selected" : s.approvalStatus).replace("Selected", "Approved")}</td>
                <td class="py-3 flex gap-2">
                  <button onclick="adminSetStudent(${s.id}, 'Approved')" class="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold">Approve</button>
                  <button onclick="adminSetStudent(${s.id}, 'Pending')" class="px-3 py-1 rounded-lg bg-amber-100 text-amber-800 text-xs font-semibold">Pending</button>
                  <button onclick="adminSetStudent(${s.id}, 'Rejected')" class="px-3 py-1 rounded-lg bg-red-100 text-red-700 text-xs font-semibold">Reject</button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </div>

    <div class="bg-white rounded-2xl border border-slate-200 p-6">
      <h3 class="font-bold text-lg mb-4">Manage Student Applications</h3>
      <div class="overflow-x-auto">
        <table class="w-full text-left text-sm">
          <thead class="text-xs uppercase text-slate-400 border-b"><tr><th class="pb-2">App ID</th><th class="pb-2">Student</th><th class="pb-2">Job</th><th class="pb-2">Relocate</th><th class="pb-2">Status</th></tr></thead>
          <tbody class="divide-y divide-slate-100">
            ${apps.length ? apps.map(a => `
              <tr>
                <td class="py-3 font-mono text-xs">${a.id}</td>
                <td class="py-3"><div class="font-semibold">${a.studentName}</div><div class="text-xs text-slate-500">${a.studentEmail}</div></td>
                <td class="py-3"><div class="font-semibold">${a.jobRole}</div><div class="text-xs text-slate-500">${a.company} (${a.jobId})</div></td>
                <td class="py-3 text-xs">${a.relocate}</td>
                <td class="py-3">
                  <select onchange="adminSetApp('${a.id}', this.value)" class="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold">
                    ${["Pending", "Reviewing", "Selected", "Rejected"].map(st => `<option value="${st}" ${a.status === st ? "selected" : ""}>${st}</option>`).join("")}
                  </select>
                </td>
              </tr>
            `).join("") : `<tr><td colspan="5" class="py-6 text-center text-slate-400">No applications yet.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

async function adminSetStudent(id, status) {
  const res = await fetch(`${API_BASE}/admin/students/${id}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status })
  });
  if (res.ok) {
    showToast(`Student status updated to ${status}.`, "success");
    renderAdminDashboard();
  }
}

async function adminSetApp(appId, status) {
  const res = await fetch(`${API_BASE}/admin/applications/${appId}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status })
  });
  if (res.ok) {
    showToast(`Application ${appId} updated to ${status}.`, "success");
  }
}

window.addEventListener("DOMContentLoaded", () => {
  addEducationRow("reg-edu-container", { level: "Graduation", institution: "", year: "", score: "" });
  bootSession();
});
