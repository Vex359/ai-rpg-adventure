const storyDiv = document.getElementById("story");
const gameDiv = document.getElementById("game");
const startScreen = document.getElementById("startScreen");
const input = document.getElementById("action");
const hpBarInner = document.getElementById("hpBarInner");
const hpText = document.getElementById("hpText");
const goldAmount = document.getElementById("goldAmount");
const invList = document.getElementById("invList");
const goalText = document.getElementById("goalText");
const turnText = document.getElementById("turnText");
const gameOverScreen = document.getElementById("gameOverScreen");
const gameOverIcon = document.getElementById("gameOverIcon");
const gameOverTitle = document.getElementById("gameOverTitle");
const gameOverMsg = document.getElementById("gameOverMsg");
const gameOverGoal = document.getElementById("gameOverGoal");

const MAX_HP = 100;

let selectedDifficulty = "medium";

const ITEM_ICONS = {
    "sword": "\u2694",
    "shield": "\u{1F6E1}",
    "potion": "\u2697",
    "health potion": "\u2697",
    "bow": "\u{1F3F9}",
    "axe": "\u{1FA93}",
    "key": "\u{1F511}",
    "scroll": "\u{1F4DC}",
    "ring": "\u{1F48D}",
    "gem": "\u{1F48E}",
    "coin": "\u26AA",
    "gold": "\u26AA",
    "map": "\u{1F5FA}",
    "torch": "\u{1F525}",
    "cloak": "\u{1F9E5}",
    "helmet": "\u26D1",
    "boots": "\u{1F462}",
    "amulet": "\u{1F4FF}",
    "staff": "\u{1FA84}",
    "dagger": "\u{1F5E1}",
    "ring of": "\u{1F48D}",
    "armor": "\u{1F6E1}"
};

function getItemIcon(name) {
    const lower = name.toLowerCase();
    for (const [key, icon] of Object.entries(ITEM_ICONS)) {
        if (lower.includes(key)) return icon;
    }
    return "\u2B50";
}

function createParticles() {
    const container = document.getElementById("particles");
    const colors = [
        "rgba(200,170,100,0.6)",
        "rgba(200,170,100,0.3)",
        "rgba(150,130,80,0.4)",
        "rgba(255,220,130,0.3)",
        "rgba(100,90,60,0.3)"
    ];

    for (let i = 0; i < 40; i++) {
        const p = document.createElement("div");
        p.classList.add("particle");

        const size = Math.random() * 4 + 2;
        const left = Math.random() * 100;
        const duration = Math.random() * 15 + 10;
        const delay = Math.random() * 20;
        const drift = (Math.random() - 0.5) * 200;
        const color = colors[Math.floor(Math.random() * colors.length)];

        p.style.width = size + "px";
        p.style.height = size + "px";
        p.style.left = left + "%";
        p.style.background = color;
        p.style.boxShadow = "0 0 " + (size * 2) + "px " + color;
        p.style.setProperty("--drift", drift + "px");
        p.style.animationDuration = duration + "s";
        p.style.animationDelay = delay + "s";

        container.appendChild(p);
    }
}

function updateStats(state) {
    const hp = Math.max(0, state.hp);
    const pct = Math.min(100, (hp / MAX_HP) * 100);
    hpBarInner.style.width = pct + "%";
    hpText.textContent = hp + " / " + MAX_HP;

    if (pct < 30) {
        hpBarInner.style.background = "linear-gradient(90deg, #7b1a1a, #c0392b)";
    } else if (pct < 60) {
        hpBarInner.style.background = "linear-gradient(90deg, #c0392b, #e67e22)";
    } else {
        hpBarInner.style.background = "linear-gradient(90deg, #c0392b, #e74c3c, #ff6b6b)";
    }

    goldAmount.textContent = state.gold;
    goldAmount.classList.remove("bump");
    void goldAmount.offsetWidth;
    goldAmount.classList.add("bump");

    goalText.textContent = state.goal || "No goal set";
    goalText.title = state.goal || "";

    const turnsUsed = 10 - (state.turnsLeft || 10) + 1;
    turnText.textContent = turnsUsed + " / 10";
    if ((state.turnsLeft || 10) <= 3) {
        turnText.classList.add("urgent");
    } else {
        turnText.classList.remove("urgent");
    }

    invList.innerHTML = "";
    state.inventory.forEach(function(item) {
        const div = document.createElement("div");
        div.classList.add("invItem");
        div.innerHTML = '<span class="invItemIcon">' + getItemIcon(item) + '</span>' + item;
        invList.appendChild(div);
    });
}

function pickDifficulty(diff) {
    selectedDifficulty = diff;
    startGame();
}

async function startGame() {
    startScreen.classList.add("fade-out");

    setTimeout(async function() {
        startScreen.style.display = "none";
        gameDiv.style.display = "grid";
        gameOverScreen.style.display = "none";
        storyDiv.innerHTML = '<p class="storyNarrator"><i>Generating your adventure... (this may take a few seconds)</i></p>';

        try {
            const response = await fetch("/start", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ difficulty: selectedDifficulty })
            });
            const data = await response.json();

            if (data.error) {
                storyDiv.innerHTML = '<p class="storyError"><b>Error:</b> ' + data.error + '</p><p class="storyNarrator">Try again in a moment.</p>';
                return;
            }

            storyDiv.innerHTML = '<p class="storyNarrator"><b>Game:</b> ' + data.story + '</p><hr>';
            updateStats(data.state);
            input.focus();
        } catch (err) {
            storyDiv.innerHTML = '<p class="storyError"><b>Network Error:</b> ' + err.message + '</p><p class="storyNarrator">Make sure the server is running on port 3000.</p>';
        }
    }, 800);
}

async function sendAction() {
    const action = input.value.trim();
    if (!action) return;

    input.value = "";
    storyDiv.innerHTML += '<p class="storyYou"><b>You:</b> ' + action + '</p>';
    storyDiv.innerHTML += '<p class="thinking-dots" id="thinkingDots"><span class="dot"></span><span class="dot"></span><span class="dot"></span></p>';
    storyDiv.scrollTop = storyDiv.scrollHeight;

    try {
        const response = await fetch("/action", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action })
        });

        const data = await response.json();

        const dotsEl = document.getElementById("thinkingDots");
        if (dotsEl) dotsEl.remove();

        if (data.error && !data.gameOver) {
            storyDiv.innerHTML += '<p class="storyError"><b>Error:</b> ' + data.error + '</p>';
            return;
        }

        storyDiv.innerHTML += '<p class="storyNarrator"><b>Game:</b> ' + data.story + '</p><hr>';
        updateStats(data.state);
        storyDiv.scrollTop = storyDiv.scrollHeight;

        if (data.gameOver) {
            input.disabled = true;
            setTimeout(function() {
                showGameOver(data);
            }, 1000);
        } else {
            input.focus();
        }
    } catch (err) {
        storyDiv.innerHTML += '<p class="storyError"><b>Network Error:</b> ' + err.message + '</p>';
    }
}

function showGameOver(data) {
    const state = data.state;

    if (data.win) {
        gameOverIcon.textContent = "\u{1F3C6}";
        gameOverTitle.textContent = "VICTORY!";
        gameOverTitle.className = "win";
        gameOverMsg.textContent = "You completed your quest with " + state.hp + " HP remaining and " + state.gold + " gold!";
    } else if (state.hp <= 0 || data.goalReached === false) {
        gameOverIcon.textContent = "\u{1F480}";
        gameOverTitle.textContent = "DEFEATED";
        gameOverTitle.className = "lose";
        if (state.hp <= 0) {
            gameOverMsg.textContent = "You were slain in battle. The darkness consumes you...";
        } else {
            gameOverMsg.textContent = "Time ran out! You failed to complete your quest before the turns expired.";
        }
    } else {
        gameOverIcon.textContent = "\u{1F480}";
        gameOverTitle.textContent = "GAME OVER";
        gameOverTitle.className = "lose";
        gameOverMsg.textContent = "Your adventure has come to an end.";
    }

    gameOverGoal.textContent = "Goal: " + (state.goal || "Unknown");
    gameOverScreen.style.display = "flex";
}

function reviewChat() {
    gameOverScreen.style.display = "none";
    storyDiv.scrollTop = storyDiv.scrollHeight;
}

function resetToStart() {
    gameOverScreen.style.display = "none";
    gameDiv.style.display = "none";
    startScreen.style.display = "flex";
    startScreen.classList.remove("fade-out");
    input.disabled = false;
    input.value = "";
    storyDiv.innerHTML = "";
}

createParticles();
