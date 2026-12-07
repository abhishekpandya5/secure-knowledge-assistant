(() => {
  "use strict";

  const REFUSAL = "I don't know.";
  const CITATION_PATTERN =
    /\[Source: ([^\r\n]+?), Section: ([^\r\n]+?), Lines: (\d+)-(\d+)\]/g;

  const SUGGESTED_QUESTIONS = [
    "What are the office hours?",
    "How many days of annual leave do employees get?",
    "What is the salary range for Band C?",
    "Who must approve a 7,500 USD purchase?",
    "How long must passwords be?"
  ];

  /** @type {string | null} */
  let sessionApiKey = null;
  /** @type {string | null} */
  let authenticatedTeam = null;

  let healthTimer = null;
  let elapsedTimer = null;
  let requestStartedAt = 0;

  const authPanel = document.getElementById("auth-panel");
  const chatPanel = document.getElementById("chat-panel");
  const authForm = document.getElementById("auth-form");
  const apiKeyInput = document.getElementById("api-key-input");
  const authError = document.getElementById("auth-error");
  const connectBtn = document.getElementById("connect-btn");
  const teamValue = document.getElementById("team-value");
  const messagesEl = document.getElementById("messages");
  const askForm = document.getElementById("ask-form");
  const questionInput = document.getElementById("question-input");
  const sendBtn = document.getElementById("send-btn");
  const elapsedEl = document.getElementById("elapsed");
  const clearChatBtn = document.getElementById("clear-chat-btn");
  const logoutBtn = document.getElementById("logout-btn");
  const suggestionList = document.getElementById("suggestion-list");
  const healthIndicator = document.getElementById("health-indicator");
  const healthLabel = document.getElementById("health-label");
  const messageTemplate = document.getElementById("message-template");

  function setAuthError(message) {
    if (!message) {
      authError.hidden = true;
      authError.textContent = "";
      return;
    }

    authError.hidden = false;
    authError.textContent = message;
  }

  function parseAnswer(answerText) {
    const citations = [];
    const matches = [...String(answerText || "").matchAll(CITATION_PATTERN)];

    for (const match of matches) {
      citations.push({
        title: match[1],
        section: match[2],
        start: match[3],
        end: match[4],
        raw: match[0]
      });
    }

    const body = String(answerText || "")
      .replace(CITATION_PATTERN, "")
      .trim()
      .replace(/\n{3,}/g, "\n\n");

    return { body, citations };
  }

  function createMessage(role, options = {}) {
    const fragment = messageTemplate.content.cloneNode(true);
    const article = fragment.querySelector(".message");
    const meta = fragment.querySelector(".message-meta");
    const body = fragment.querySelector(".message-body");
    const citationList = fragment.querySelector(".citation-list");

    article.classList.add(role === "user" ? "message-user" : "message-assistant");

    if (options.loading) {
      article.classList.add("message-loading");
      meta.textContent = "Assistant";
      const loading = document.createElement("div");
      loading.className = "loading-row";
      loading.setAttribute("aria-busy", "true");

      const dots = document.createElement("span");
      dots.className = "loading-dots";
      dots.setAttribute("aria-hidden", "true");
      for (let i = 0; i < 3; i += 1) {
        dots.appendChild(document.createElement("span"));
      }

      const label = document.createElement("span");
      label.textContent = "Generating answer…";

      loading.appendChild(dots);
      loading.appendChild(label);
      body.appendChild(loading);
      article.dataset.messageId = options.id || "";
      return { node: article, bodyEl: body };
    }

    if (role === "user") {
      meta.textContent = "You";
      body.textContent = options.text || "";
    } else {
      meta.textContent = "Assistant";
      const answerText = options.answerText || "";

      if (answerText.trim() === REFUSAL) {
        article.classList.add("message-refusal");
        body.textContent = REFUSAL;
      } else if (options.isError) {
        article.classList.add("message-error");
        body.textContent = options.text || "Something went wrong.";
      } else {
        const { body: mainBody, citations } = parseAnswer(answerText);
        body.textContent = mainBody || answerText;

        if (citations.length > 0) {
          citationList.hidden = false;
          for (const cite of citations) {
            const item = document.createElement("li");
            item.textContent = `${cite.title} — ${cite.section} (lines ${cite.start}-${cite.end})`;
            citationList.appendChild(item);
          }
        }
      }
    }

    return { node: article };
  }

  function scrollMessagesToEnd() {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function appendMessage(role, options) {
    const built = createMessage(role, options);
    messagesEl.appendChild(built.node);
    scrollMessagesToEnd();
    return built;
  }

  function clearMessages() {
    messagesEl.replaceChildren();
  }

  function setBusy(busy) {
    sendBtn.disabled = busy;
    questionInput.disabled = busy;
    clearChatBtn.disabled = busy;

    for (const chip of suggestionList.querySelectorAll(".chip")) {
      chip.disabled = busy;
    }
  }

  function startElapsedTimer() {
    requestStartedAt = Date.now();
    elapsedEl.textContent = "Elapsed: 0.0s";

    elapsedTimer = window.setInterval(() => {
      const seconds = ((Date.now() - requestStartedAt) / 1000).toFixed(1);
      elapsedEl.textContent = `Elapsed: ${seconds}s`;
    }, 200);
  }

  function stopElapsedTimer() {
    if (elapsedTimer) {
      window.clearInterval(elapsedTimer);
      elapsedTimer = null;
    }
  }

  async function checkHealth() {
    try {
      const response = await fetch("/health", {
        method: "GET",
        cache: "no-store"
      });

      if (!response.ok) {
        throw new Error("unhealthy");
      }

      const data = await response.json();

      if (data.status === "healthy") {
        healthIndicator.className = "health-indicator health-healthy";
        healthLabel.textContent = "Service healthy";
      } else {
        throw new Error("unhealthy");
      }
    } catch {
      healthIndicator.className = "health-indicator health-unhealthy";
      healthLabel.textContent = "Service unavailable";
    }
  }

  function startHealthPolling() {
    checkHealth();
    healthTimer = window.setInterval(checkHealth, 30000);
  }

  function teamLabel(team) {
    if (team === "all") {
      return "general (shared)";
    }

    return team;
  }

  async function connectWithApiKey(apiKey) {
    const response = await fetch("/api/identity", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`
      },
      cache: "no-store"
    });

    if (response.status === 401) {
      throw new Error("Invalid or unauthorized API key.");
    }

    if (!response.ok) {
      throw new Error("Unable to verify API key. Please try again.");
    }

    const data = await response.json();

    if (!data || typeof data.team !== "string") {
      throw new Error("Unexpected identity response.");
    }

    return data.team;
  }

  function showChat() {
    authPanel.hidden = true;
    chatPanel.hidden = false;
    questionInput.focus();
  }

  function showAuth() {
    chatPanel.hidden = true;
    authPanel.hidden = false;
    apiKeyInput.focus();
  }

  function logout() {
    sessionApiKey = null;
    authenticatedTeam = null;
    apiKeyInput.value = "";
    questionInput.value = "";
    teamValue.textContent = "—";
    clearMessages();
    setAuthError("");
    stopElapsedTimer();
    elapsedEl.textContent = "";
    setBusy(false);
    showAuth();
  }

  function renderSuggestions() {
    suggestionList.replaceChildren();

    for (const question of SUGGESTED_QUESTIONS) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "chip";
      button.textContent = question;
      button.addEventListener("click", () => {
        if (sendBtn.disabled) {
          return;
        }

        questionInput.value = question;
        questionInput.focus();
      });
      suggestionList.appendChild(button);
    }
  }

  async function submitQuestion(question) {
    if (!sessionApiKey) {
      return;
    }

    const cleanQuestion = question.trim();

    if (!cleanQuestion) {
      return;
    }

    appendMessage("user", { text: cleanQuestion });
    questionInput.value = "";
    setBusy(true);
    startElapsedTimer();

    const loading = appendMessage("assistant", { loading: true, id: "pending" });

    try {
      const response = await fetch("/ask", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionApiKey}`
        },
        body: JSON.stringify({ question: cleanQuestion })
      });

      loading.node.remove();

      if (response.status === 401) {
        appendMessage("assistant", {
          isError: true,
          text: "Your session is no longer authorized. Please log out and connect again."
        });
        return;
      }

      let payload;

      try {
        payload = await response.json();
      } catch {
        throw new Error("The server returned an unreadable response.");
      }

      if (!response.ok) {
        const message =
          typeof payload.error === "string"
            ? payload.error
            : "The server could not process your question.";
        appendMessage("assistant", { isError: true, text: message });
        return;
      }

      if (typeof payload.team === "string") {
        authenticatedTeam = payload.team;
        teamValue.textContent = teamLabel(authenticatedTeam);
      }

      appendMessage("assistant", {
        answerText: typeof payload.answer === "string" ? payload.answer : ""
      });
    } catch (error) {
      loading.node.remove();

      const offline = typeof navigator !== "undefined" && navigator.onLine === false;
      const message = offline
        ? "Network connection appears to be offline."
        : error instanceof Error
          ? error.message
          : "A network error occurred.";

      appendMessage("assistant", { isError: true, text: message });
    } finally {
      stopElapsedTimer();
      setBusy(false);
    }
  }

  authForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    setAuthError("");

    const apiKey = apiKeyInput.value.trim();

    if (!apiKey) {
      setAuthError("Please enter an API key.");
      return;
    }

    connectBtn.disabled = true;

    try {
      const team = await connectWithApiKey(apiKey);
      sessionApiKey = apiKey;
      authenticatedTeam = team;
      teamValue.textContent = teamLabel(team);
      apiKeyInput.value = "";
      showChat();
    } catch (error) {
      sessionApiKey = null;
      authenticatedTeam = null;

      const message =
        error instanceof Error ? error.message : "Connection failed.";

      if (message.toLowerCase().includes("failed to fetch")) {
        setAuthError("Cannot reach the server. Check that the API is running.");
      } else {
        setAuthError(message);
      }
    } finally {
      connectBtn.disabled = false;
    }
  });

  askForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    await submitQuestion(questionInput.value);
  });

  questionInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (!sendBtn.disabled) {
        askForm.requestSubmit();
      }
    }
  });

  clearChatBtn.addEventListener("click", () => {
    clearMessages();
    elapsedEl.textContent = "";
  });

  logoutBtn.addEventListener("click", () => {
    logout();
  });

  renderSuggestions();
  startHealthPolling();
})();