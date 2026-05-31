import express from "express";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static("public"));

const MAX_TURNS = 10;

let gameState = {
    hp: 100,
    gold: 20,
    inventory: ["Sword"],
    turnsLeft: MAX_TURNS,
    difficulty: "medium",
    goal: ""
};

const MODELS = [
    "nvidia/nemotron-3-super-120b-a12b:free",
    "openai/gpt-oss-120b:free",
    "openai/gpt-oss-20b:free",
    "nvidia/nemotron-3-nano-30b-a3b:free"
];

const DIFFICULTY_PROMPTS = {
    easy: "You are a kind and forgiving fantasy RPG narrator. The world is relatively safe. Enemies are weak. Traps are obvious. Reward the player generously. Only cause minor setbacks. The player should feel like a hero.",
    medium: "You are a balanced fantasy RPG narrator. The world has moderate danger. Challenge the player but give them a fair chance. Mix rewards with risks. Keep things exciting but winnable.",
    hard: "You are a ruthless fantasy RPG narrator. The world is dangerous and unforgiving. Enemies are cunning and strong. Traps are deadly. Be harsh with HP losses and setbacks. Make the player fight for every inch. Do not go easy on them.",
    extreme: "You are a diabolical, merciless fantasy RPG narrator. Your sole purpose is to DEFEAT the player. Create seemingly impossible situations. Set elaborate traps. Deploy overwhelming enemies. Make every choice feel like a lose-lose. The player must be incredibly creative and lucky to survive. Be relentless and cruel. Try your absolute hardest to kill the player or make them fail their goal."
};

function extractJSON(text) {
    const cleaned = text
        .replace(/```json/g, "")
        .replace(/```/g, "")
        .trim();

    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
        return JSON.parse(match[0]);
    }
    return JSON.parse(cleaned);
}

async function callAI(prompt) {
    let lastError = null;

    for (const model of MODELS) {
        try {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 20000);

            const response = await fetch(
                "https://openrouter.ai/api/v1/chat/completions",
                {
                    method: "POST",
                    signal: controller.signal,
                    headers: {
                        "Authorization": "Bearer " + process.env.OPENROUTER_API_KEY,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        model: model,
                        messages: [
                            {
                                role: "system",
                                content: "You are a fantasy RPG narrator. Always reply with ONLY valid JSON, no extra text."
                            },
                            {
                                role: "user",
                                content: prompt
                            }
                        ]
                    })
                }
            );

            clearTimeout(timeout);
            const data = await response.json();

            if (data.error) {
                console.error(model + " error:", data.error.message);
                lastError = data.error.message;
                continue;
            }

            console.log("Using model:", model);
            return data.choices[0].message.content;

        } catch (err) {
            console.error(model + " failed:", err.message);
            lastError = err.message;
            continue;
        }
    }

    throw new Error("All models failed: " + lastError);
}

app.post("/start", async (req, res) => {

    const difficulty = req.body.difficulty || "medium";

    gameState = {
        hp: 100,
        gold: 20,
        inventory: ["Sword"],
        turnsLeft: MAX_TURNS,
        difficulty: difficulty,
        goal: ""
    };

    const diffPrompt = DIFFICULTY_PROMPTS[difficulty] || DIFFICULTY_PROMPTS.medium;

    const prompt = diffPrompt + `

You MUST generate a clear, specific quest goal. A story without a goal is meaningless. The goal is the most important part of your response. Do NOT skip it. Do NOT leave it empty.

The player starts with 100 HP, 20 gold, and a Sword.
They have exactly 10 turns to complete the goal.
The goal should be realistic to complete in 10 turns for the chosen difficulty.
For EASY: simple goals like "find the lost cat" or "deliver a letter".
For MEDIUM: moderate goals like "clear the goblin camp" or "find the hidden treasure".
For HARD: tough goals like "defeat the dragon" or "survive the cursed labyrinth".
For EXTREME: nearly impossible goals like "escape the realm of death" or "defeat the god of darkness".

You MUST reply with this exact JSON structure. The "goal" field is REQUIRED and must NOT be empty:

{
  "story":"text describing the opening scene, setting, and situation",
  "goal":"a specific quest objective like Rescue the princess from the dark tower",
  "hpChange":0,
  "goldChange":0,
  "item":""
}`;

    try {

        const text = await callAI(prompt);
        const result = extractJSON(text);

        gameState.hp += result.hpChange;
        gameState.gold += result.goldChange;
        gameState.goal = result.goal || "Survive and reach safety before time runs out";

        if (!gameState.goal || gameState.goal.trim() === "") {
            gameState.goal = "Survive and reach safety before time runs out";
        }

        if (result.item) {
            gameState.inventory.push(result.item);
        }

        res.json({
            state: {
                hp: gameState.hp,
                gold: gameState.gold,
                inventory: gameState.inventory,
                turnsLeft: gameState.turnsLeft,
                goal: gameState.goal
            },
            story: result.story
        });

    } catch (err) {

        console.error("Start error:", err.message);

        res.status(500).json({
            error: err.message || "AI Error"
        });
    }
});

app.post("/action", async (req, res) => {

    const action = req.body.action;

    if (!action) {
        return res.status(400).json({
            error: "No action provided"
        });
    }

    if (gameState.turnsLeft <= 0) {
        return res.status(400).json({
            error: "Game over! You ran out of turns.",
            gameOver: true
        });
    }

    if (gameState.hp <= 0) {
        return res.status(400).json({
            error: "Game over! You have been defeated.",
            gameOver: true
        });
    }

    const diffPrompt = DIFFICULTY_PROMPTS[gameState.difficulty] || DIFFICULTY_PROMPTS.medium;
    const turnsUsed = MAX_TURNS - gameState.turnsLeft + 1;
    const urgency = gameState.turnsLeft <= 3 ? " URGENT: Only " + gameState.turnsLeft + " turns left! The story should be building toward a climax." : "";

    const prompt = diffPrompt + `

You are narrating an active RPG game.
GOAL: ${gameState.goal}
Turn ${turnsUsed} of ${MAX_TURNS}. Turns remaining: ${gameState.turnsLeft}.${urgency}

Player stats:
HP: ${gameState.hp}
Gold: ${gameState.gold}
Inventory: ${gameState.inventory.join(", ")}

Player action:
${action}

If the player has achieved the goal, set "goalReached" to true in the JSON.
If the player has died (HP <= 0), set "playerDead" to true.
On the last turn (turn 10), resolve the final action and determine if the goal was reached.
If the player fails to reach the goal by turn 10, set "goalReached" to false.

Reply with ONLY JSON:

{
  "story":"text describing what happens",
  "hpChange":0,
  "goldChange":0,
  "item":"",
  "goalReached":false,
  "playerDead":false
}`;

    try {

        const text = await callAI(prompt);
        const result = extractJSON(text);

        gameState.hp += result.hpChange;
        gameState.gold += result.goldChange;
        gameState.turnsLeft--;

        if (result.item) {
            gameState.inventory.push(result.item);
        }

        let gameOver = false;
        let win = false;

        if (result.playerDead || gameState.hp <= 0) {
            gameOver = true;
            gameState.hp = Math.max(0, gameState.hp);
        } else if (result.goalReached) {
            gameOver = true;
            win = true;
        } else if (gameState.turnsLeft <= 0) {
            gameOver = true;
        }

        res.json({
            state: {
                hp: gameState.hp,
                gold: gameState.gold,
                inventory: gameState.inventory,
                turnsLeft: gameState.turnsLeft,
                goal: gameState.goal
            },
            story: result.story,
            gameOver: gameOver,
            win: win,
            goalReached: result.goalReached || false
        });

    } catch (err) {

        console.error("Action error:", err.message);

        res.status(500).json({
            error: err.message || "AI Error"
        });
    }
});

app.listen(3000, () => {
    console.log("Running on port 3000");
});
