
/* =========================================
   DEMAND SCRIPT - APP.JS
========================================= */

/* SUPABASE CONFIG */
const SUPABASE_URL = "https://jvvhbcsaovmmfvhzztqs.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_J14I-KPhNe5U4ClyQe2lHA_Bi8mDFkV";

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY
);

let currentUser = null;
let currentProfile = null;
let allScripts = [];
let currentScript = null;
let taskList = [];

/* =========================================
   SAFE HTML
========================================= */

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

/* =========================================
   LOADING SCREEN
========================================= */

function setLoadingProgress(value, message) {
  const progress = document.getElementById("loading-progress");
  const text = document.getElementById("loading-text");

  if (progress) {
    progress.style.width = `${Math.min(100, value)}%`;
  }

  if (text && message) {
    text.textContent = message;
  }
}

function finishLoading() {
  setLoadingProgress(100, "READY");

  const screen = document.getElementById("loading-screen");

  if (screen) {
    screen.classList.add("done");

    setTimeout(() => {
      screen.style.display = "none";
    }, 700);
  }
}

/* =========================================
   PAGE NAVIGATION
========================================= */

function showPage(pageId) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.remove("active");
  });

  const page = document.getElementById(pageId);

  if (page) {
    page.classList.add("active");
  }

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function showHome() {
  showPage("homePage");
}

function openPublish() {
  if (!currentUser || !currentProfile?.discord_verified) {
    alert("Please verify with Discord first.");
    return;
  }

  showPage("publishPage");
}

function openSettings() {
  if (!currentUser) return;
  showPage("settingsPage");
}

function openProfile() {
  if (!currentUser) return;

  showPage("profilePage");
  loadMyPosts();
}

/* =========================================
   HEADER / MEMBER DISPLAY
========================================= */

function updateHeader() {
  const verifyBtn = document.getElementById("verifyBtn");
  const postBtn = document.getElementById("postBtn");
  const memberBar = document.getElementById("memberBar");
  const roleBadge = document.getElementById("roleBadge");
  const settingsBtn = document.getElementById("settingsBtn");

  if (!currentUser || !currentProfile?.discord_verified) {
    verifyBtn?.classList.remove("hidden");
    postBtn?.classList.add("hidden");
    memberBar?.classList.add("hidden");
    roleBadge?.classList.add("hidden");
    settingsBtn?.classList.add("hidden");
    return;
  }

  verifyBtn?.classList.add("hidden");
  postBtn?.classList.remove("hidden");
  memberBar?.classList.remove("hidden");
  roleBadge?.classList.remove("hidden");
  settingsBtn?.classList.remove("hidden");

  const username =
    currentProfile.discord_username ||
    currentUser.user_metadata?.full_name ||
    currentUser.user_metadata?.name ||
    "Discord User";

  const avatar =
    currentProfile.avatar_url ||
    currentUser.user_metadata?.avatar_url ||
    currentUser.user_metadata?.picture ||
    "";

  const memberName = document.getElementById("memberName");
  const memberAvatar = document.getElementById("memberAvatar");
  const memberRole = document.getElementById("memberRole");
  const badge = document.getElementById("roleBadge");

  if (memberName) memberName.textContent = username;

  if (memberAvatar) {
    memberAvatar.src = avatar;
    memberAvatar.onerror = () => {
      memberAvatar.src = "https://cdn.discordapp.com/embed/avatars/0.png";
    };
  }

  const role = currentProfile.role || "member";

  const roleNames = {
    member: "👥 MEMBER",
    trusted: "💎 TRUSTED",
    staff: "🛡 STAFF",
    admin: "⚡ ADMIN",
    owner: "👑 OWNER"
  };

  const roleText = roleNames[role] || "👥 MEMBER";

  if (memberRole) memberRole.textContent = roleText;
  if (badge) badge.textContent = roleText;

  const isPrivileged = ["owner", "admin", "staff"].includes(role);

  if (settingsBtn) {
    settingsBtn.classList.toggle("hidden", !isPrivileged);
    settingsBtn.title = isPrivileged ? `${role} settings` : "Settings";
  }
}

/* =========================================
   DISCORD VERIFICATION
========================================= */

async function loginWithDiscord() {
  try {
    const { error } = await db.auth.signInWithOAuth({
      provider: "discord",
      options: {
        redirectTo: window.location.origin,
        scopes: "identify"
      }
    });

    if (error) throw error;
  } catch (error) {
    console.error(error);
    alert("Discord login failed: " + error.message);
  }
}

async function syncDiscordVerification() {
  if (!currentUser) return;

  const { data, error } = await db.functions.invoke(
    "demand-verification",
    {
      body: { action: "sync_login" }
    }
  );

  if (error) {
    console.error("Verification sync error:", error);
    throw error;
  }

  return data;
}

/* =========================================
   PROFILE LOADING
========================================= */

async function loadProfile() {
  if (!currentUser) {
    currentProfile = null;
    updateHeader();
    return;
  }

  try {
    await syncDiscordVerification();

    const { data, error } = await db
      .from("profiles")
      .select("*")
      .eq("id", currentUser.id)
      .maybeSingle();

    if (error) throw error;

    currentProfile = data;

    if (currentProfile) {
      const nicknameInput = document.getElementById("nicknameInput");
      const bioInput = document.getElementById("bioInput");
      const languageInput = document.getElementById("languageInput");

      const profileName = document.getElementById("profileName");
      const profileAvatar = document.getElementById("profileAvatar");

      if (nicknameInput) {
        nicknameInput.value = currentProfile.nickname || "";
      }

      if (bioInput) {
        bioInput.value = currentProfile.bio || "";
      }

      if (languageInput) {
        languageInput.value = currentProfile.language || "en";
      }

      if (profileName) {
        profileName.textContent =
          currentProfile.nickname ||
          currentProfile.discord_username ||
          "Member";
      }

      if (profileAvatar) {
        profileAvatar.src = currentProfile.avatar_url || "";
      }
    }

    updateHeader();

  } catch (error) {
    console.error("Profile error:", error);
    currentProfile = null;
    updateHeader();
  }
}

/* =========================================
   LOGOUT
========================================= */

async function logout() {
  try {
    if (currentUser) {
      await db.functions.invoke("demand-verification", {
        body: { action: "logout" }
      });
    }

    const { error } = await db.auth.signOut();

    if (error) throw error;

    currentUser = null;
    currentProfile = null;

    updateHeader();
    showHome();

    alert("You have logged out.");

  } catch (error) {
    console.error(error);
    alert("Logout failed: " + error.message);
  }
}

/* =========================================
   SAVE PROFILE
========================================= */

async function saveProfile() {
  if (!currentUser || !currentProfile?.discord_verified) {
    alert("Please verify first.");
    return;
  }

  const nickname =
    document.getElementById("nicknameInput")?.value.trim() || "";

  const bio =
    document.getElementById("bioInput")?.value.trim() || "";

  const language =
    document.getElementById("languageInput")?.value || "en";

  const { error } = await db
    .from("profiles")
    .update({
      nickname,
      bio,
      language
    })
    .eq("id", currentUser.id);

  if (error) {
    console.error(error);
    alert("Could not save profile: " + error.message);
    return;
  }

  await loadProfile();
  alert("Profile saved!");
}

/* =========================================
   PUBLISH TABS
========================================= */

function switchPublishTab(tab, button) {
  const main = document.getElementById("publishMain");
  const buttons = document.getElementById("publishButtons");

  main?.classList.toggle("hidden", tab !== "main");
  buttons?.classList.toggle("hidden", tab !== "buttons");

  document.querySelectorAll(".tabs .tab").forEach(item => {
    item.classList.remove("active");
  });

  button?.classList.add("active");
}

/* =========================================
   THUMBNAIL PREVIEW
========================================= */

const imageInput = document.getElementById("scriptImage");

imageInput?.addEventListener("input", () => {
  const image = document.getElementById("thumbnailPreview");
  const url = imageInput.value.trim();

  if (!image) return;

  if (url) {
    image.src = url;
    image.classList.remove("hidden");

    image.onerror = () => {
      image.classList.add("hidden");
    };
  } else {
    image.classList.add("hidden");
  }
});

/* =========================================
   TASK BUTTONS
========================================= */

function addTaskButton() {
  const type = document.getElementById("taskType")?.value;
  const url = document.getElementById("taskUrl")?.value.trim();

  if (!url || !/^https?:\/\/.+/i.test(url)) {
    alert("Enter a valid URL starting with https://");
    return;
  }

  const labels = {
    roblox_profile: "Follow Roblox Account",
    roblox_group: "Join Roblox Community",
    youtube_channel: "Subscribe to YouTube Channel",
    youtube_video: "Watch YouTube Video",
    tiktok_profile: "Follow TikTok Account",
    tiktok_video: "Like TikTok Video",
    instagram_profile: "Follow Instagram Account",
    instagram_post: "Like Instagram Post",
    x_profile: "Follow X Account",
    x_post: "Like X Post",
    discord: "Join Discord Server",
    telegram: "Join Telegram Channel",
    website: "Visit Website"
  };

  taskList.push({
    label: labels[type] || "Visit Website",
    action_type: type,
    destination_url: url
  });

  document.getElementById("taskUrl").value = "";

  renderTaskList();
}

function renderTaskList() {
  const container = document.getElementById("taskButtonsList");

  if (!container) return;

  container.innerHTML = "";

  taskList.forEach((task, index) => {
    const item = document.createElement("div");
    item.className = "task-item";

    const name = document.createElement("span");
    name.textContent = task.label;

    const remove = document.createElement("button");
    remove.textContent = "REMOVE";
    remove.onclick = () => {
      taskList.splice(index, 1);
      renderTaskList();
    };

    item.append(name, remove);
    container.appendChild(item);
  });
}

/* =========================================
   PUBLISH SCRIPT
========================================= */

async function publishScript() {
  if (!currentUser || !currentProfile?.discord_verified) {
    alert("You must verify with Discord before posting.");
    return;
  }

  const title = document.getElementById("scriptTitle").value.trim();
  const description = document.getElementById("scriptDescription").value.trim();
  const hashtags = document.getElementById("scriptHashtags").value.trim();
  const imageUrl = document.getElementById("scriptImage").value.trim();
  const code = document.getElementById("scriptCode").value;

  const keyChoice = document.querySelector(
    'input[name="keyChoice"]:checked'
  );

  if (!title || !code.trim()) {
    alert("Enter a script title and script code.");
    return;
  }

  const requiresKey = keyChoice?.value === "true";

  const button = document.querySelector("#publishMain .primary-btn");
  if (button) {
    button.disabled = true;
    button.textContent = "PUBLISHING...";
  }

  try {
    const { data, error } = await db
      .from("scripts")
      .insert({
        user_id: currentUser.id,
        title,
        description,
        hashtags,
        image_url: imageUrl || null,
        code,
        requires_key: requiresKey
      })
      .select()
      .single();

    if (error) throw error;

    if (taskList.length > 0) {
      const rows = taskList.map(task => ({
        script_id: data.id,
        label: task.label,
        action_type: task.action_type,
        destination_url: task.destination_url
      }));

      const { error: taskError } = await db
        .from("script_buttons")
        .insert(rows);

      if (taskError) {
        console.error(taskError);
        alert("Script published, but its task buttons could not be saved.");
      }
    }

    taskList = [];
    renderTaskList();

    document.getElementById("scriptTitle").value = "";
    document.getElementById("scriptDescription").value = "";
    document.getElementById("scriptHashtags").value = "";
    document.getElementById("scriptImage").value = "";
    document.getElementById("scriptCode").value = "";
    document.getElementById("thumbnailPreview").classList.add("hidden");

    alert("Script published!");

    showHome();
    await loadScripts();

  } catch (error) {
    console.error(error);
    alert("Publishing failed: " + error.message);
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "PUBLISH SCRIPT";
    }
  }
}

/* =========================================
   LOAD PUBLIC SCRIPTS
========================================= */

async function loadScripts() {
  const container = document.getElementById("scriptsList");

  if (container) {
    container.innerHTML = '<div class="empty-state">Loading scripts...</div>';
  }

  const { data, error } = await db
    .from("scripts")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.error(error);

    if (container) {
      container.innerHTML =
        '<div class="empty-state">Could not load scripts. Check your Supabase tables and permissions.</div>';
    }

    return;
  }

  allScripts = data || [];

  await renderScripts(allScripts);
}

/* =========================================
   SCRIPT CARDS
========================================= */

async function renderScripts(scripts) {
  const container = document.getElementById("scriptsList");

  if (!container) return;

  container.innerHTML = "";

  if (!scripts.length) {
    container.innerHTML =
      '<div class="empty-state">No scripts found.</div>';
    return;
  }

  const userIds = [...new Set(scripts.map(script => script.user_id))];

  const { data: profiles } = await db
    .from("profiles")
    .select("id,discord_username,nickname,avatar_url")
    .in("id", userIds);

  const profileMap = new Map(
    (profiles || []).map(profile => [profile.id, profile])
  );

  for (const script of scripts) {
    const profile = profileMap.get(script.user_id);
    const creator =
      profile?.nickname ||
      profile?.discord_username ||
      "Member";

    const card = document.createElement("article");
    card.className = "script-card";

    const thumbnail = document.createElement("img");
    thumbnail.className = "script-thumbnail";
    thumbnail.alt = "Script thumbnail";
    thumbnail.src = script.image_url || "";
    thumbnail.onerror = () => {
      thumbnail.style.display = "none";
    };

    const content = document.createElement("div");
    content.className = "script-card-content";

    const title = document.createElement("h3");
    title.textContent = script.title;

    const creatorLine = document.createElement("p");
    creatorLine.textContent = "By " + creator;

    const description = document.createElement("p");
    description.textContent = script.description || "";

    const status = document.createElement("span");
    status.className = "key-status";
    status.textContent = script.requires_key ? "KEY REQUIRED" : "NO KEY";

    const views = document.createElement("span");
    views.className = "script-views";
    views.textContent = "👀 " + (script.views || 0) + " views";

    const open = document.createElement("button");
    open.className = "primary-btn";
    open.textContent = "OPEN SCRIPT";
    open.onclick = () => prepareOpenScript(script);

    content.append(title, creatorLine, description, status, views, open);

    if (script.image_url) {
      card.appendChild(thumbnail);
    }

    card.appendChild(content);
    container.appendChild(card);
  }
}

/* =========================================
   SEARCH
========================================= */

function searchScripts() {
  const query =
    document.getElementById("searchInput")?.value.toLowerCase().trim() || "";

  const filtered = allScripts.filter(script => {
    const title = (script.title || "").toLowerCase();
    const description = (script.description || "").toLowerCase();
    const hashtags = (script.hashtags || "").toLowerCase();

    return (
      title.includes(query) ||
      description.includes(query) ||
      hashtags.includes(query)
    );
  });

  renderScripts(filtered);
}

/* =========================================
   OPEN SCRIPT / TASK GATE
========================================= */

async function prepareOpenScript(script) {
  currentScript = script;

  const { data: buttons, error } = await db
    .from("script_buttons")
    .select("*")
    .eq("script_id", script.id);

  if (error) {
    console.error(error);
    alert("Could not load script task buttons.");
    return;
  }

  const tasks = buttons || [];

  if (tasks.length > 0) {
    showTaskGate(script, tasks);
  } else {
    await openScript(script);
  }
}

function showTaskGate(script, tasks) {
  const container = document.getElementById("scriptDetails");

  if (!container) return;

  container.innerHTML = `
    <div class="panel">
      <h2>${escapeHTML(script.title)}</h2>
      <p class="muted">Complete the listed steps, then confirm to continue.</p>
      <div id="taskGateButtons"></div>
      <p class="muted">External task completion is not automatically verified.</p>
      <button id="continueScriptBtn" class="primary-btn" disabled>
        WAIT 5 SECONDS...
      </button>
    </div>
  `;

  const taskContainer = document.getElementById("taskGateButtons");

  tasks.forEach(task => {
    const button = document.createElement("button");
    button.className = "secondary-btn";
    button.textContent = task.label || "OPEN TASK";

    button.onclick = () => {
      window.open(task.destination_url, "_blank", "noopener");
    };

    taskContainer.appendChild(button);
  });

  showPage("scriptPage");

  const continueButton = document.getElementById("continueScriptBtn");

  let remaining = 5;

  const timer = setInterval(() => {
    remaining--;

    if (remaining <= 0) {
      clearInterval(timer);
      continueButton.disabled = false;
      continueButton.textContent = "CONTINUE TO SCRIPT";
    } else {
      continueButton.textContent = `WAIT ${remaining} SECONDS...`;
    }
  }, 1000);

  continueButton.onclick = async () => {
    if (continueButton.disabled) return;
    await openScript(script);
  };
}

/* =========================================
   OPEN SCRIPT DETAILS
========================================= */

async function openScript(script) {
  currentScript = script;

  let viewCount = script.views || 0;

  if (currentUser) {
    const { data, error } = await db.rpc("record_script_view", {
      p_script_id: script.id
    });

    if (!error && data !== null) {
      viewCount = Number(data);
    } else if (error) {
      console.error("View recording error:", error);
    }
  }

  const container = document.getElementById("scriptDetails");

  if (!container) return;

  container.innerHTML = `
    <div class="panel">
      <h2>${escapeHTML(script.title)}</h2>
      <p>${escapeHTML(script.description || "")}</p>
      <p class="muted">${script.requires_key ? "KEY REQUIRED" : "NO KEY"} · 👀 ${viewCount} views</p>
      <pre class="script-code">${escapeHTML(script.code || "")}</pre>
      <button id="copyScriptBtn" class="primary-btn">COPY SCRIPT</button>
    </div>
  `;

  document.getElementById("copyScriptBtn").onclick = async () => {
    try {
      await navigator.clipboard.writeText(script.code || "");
      alert("Script copied!");
    } catch {
      alert("Could not copy. Please select and copy the text.");
    }
  };

  showPage("scriptPage");
  await loadScripts();
}

/* =========================================
   MY POSTS
========================================= */

async function loadMyPosts() {
  const container = document.getElementById("myPosts");

  if (!container || !currentUser) return;

  const { data, error } = await db
    .from("scripts")
    .select("*")
    .eq("user_id", currentUser.id)
    .order("created_at", { ascending: false });

  if (error) {
    container.textContent = "Could not load your posts.";
    return;
  }

  container.innerHTML = "";

  if (!data?.length) {
    container.textContent = "You haven't posted anything yet.";
    return;
  }

  data.forEach(script => {
    const item = document.createElement("div");
    item.className = "my-post-item";

    const name = document.createElement("span");
    name.textContent = script.title;

    const open = document.createElement("button");
    open.textContent = "OPEN";
    open.onclick = () => prepareOpenScript(script);

    item.append(name, open);
    container.appendChild(item);
  });
}

/* =========================================
   THEME
========================================= */

function changeTheme(theme) {
  const colors = {
    red: "#ff2525",
    blue: "#2585ff",
    purple: "#a855f7"
  };

  document.documentElement.style.setProperty(
    "--red",
    colors[theme] || colors.red
  );

  localStorage.setItem("demand_theme", theme);
}

function loadTheme() {
  const theme = localStorage.getItem("demand_theme") || "red";
  const input = document.getElementById("themeInput");

  if (input) input.value = theme;

  changeTheme(theme);
}

/* =========================================
   INITIALIZATION
========================================= */

async function initializeApp() {
  setLoadingProgress(15, "LOADING WEBSITE...");

  try {
    const { data, error } = await db.auth.getSession();

    if (error) throw error;

    currentUser = data.session?.user || null;

    setLoadingProgress(45, "CHECKING ACCOUNT...");

    if (currentUser) {
      await loadProfile();
    } else {
      currentProfile = null;
      updateHeader();
    }

    setLoadingProgress(75, "LOADING SCRIPTS...");

    await loadScripts();

    loadTheme();

    setLoadingProgress(95, "FINISHING...");

  } catch (error) {
    console.error("Initialization error:", error);
    updateHeader();
  }

  finishLoading();
}

/* AUTH STATE CHANGES */

db.auth.onAuthStateChange(async (event, session) => {
  if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
    currentUser = session?.user || null;
    await loadProfile();
    await loadScripts();
  }

  if (event === "SIGNED_OUT") {
    currentUser = null;
    currentProfile = null;
    updateHeader();
    showHome();
  }
});

/* START APP */

initializeApp();
