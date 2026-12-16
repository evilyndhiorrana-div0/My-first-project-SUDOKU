"use strict";

/* =====================================
   EVI SUDOKU! — VERSÃO BETA
===================================== */

const $ = id => document.getElementById(id);
const screens = document.querySelectorAll(".screen");

function showScreen(id) {
  screens.forEach(s => s.classList.remove("active"));
  $(id).classList.add("active");
}

/* NAVEGAÇÃO */

$("playBtn").onclick = () => {
  $("difficultyChoices").hidden = true;
  showScreen("difficulty");
};

$("themesBtn").onclick = () => showScreen("themes");
$("settingsBtn").onclick = () => showScreen("settings");
$("musicBtn").onclick = () => showScreen("music");
$("achievementsBtn").onclick = () => {
  renderAchievements();
  showScreen("achievements");
};

document.querySelectorAll("[data-back]").forEach(button => {
  button.onclick = () => showScreen(button.dataset.back);
});

/* TEMAS */

const themeButtons = document.querySelectorAll("[data-theme]");

function setTheme(theme) {
  document.body.dataset.theme = theme;
  localStorage.setItem("eviTheme", theme);
}

themeButtons.forEach(button => {
  button.onclick = () => setTheme(button.dataset.theme);
});

setTheme(localStorage.getItem("eviTheme") || "autumn");

/* CONFIGURAÇÕES */

const timeLimit = $("timeLimit");
const boardSize = $("boardSize");

timeLimit.value = localStorage.getItem("eviTime") || "10";
boardSize.value = localStorage.getItem("eviSize") || "medium";

timeLimit.onchange = () => localStorage.setItem("eviTime", timeLimit.value);
boardSize.onchange = () => localStorage.setItem("eviSize", boardSize.value);

/* MÚSICA */

let musicURL = null;

$("volume").oninput = () => {
  $("audio").volume = Number($("volume").value) / 100;
};

$("audio").volume = .5;

$("musicFile").onchange = () => {
  const file = $("musicFile").files[0];
  if (!file) return;

  if (musicURL) URL.revokeObjectURL(musicURL);
  musicURL = URL.createObjectURL(file);
  $("audio").src = musicURL;
};

$("removeMusic").onclick = () => {
  $("audio").pause();
  $("audio").removeAttribute("src");
  $("audio").load();
  $("musicFile").value = "";

  if (musicURL) URL.revokeObjectURL(musicURL);
  musicURL = null;
};

/* DADOS E PROGRESSO */

const STORAGE = "eviBetaData";

function loadData() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE)) || {
      completed: [],
      points: 0,
      achievements: [],
      games: 0
    };
  } catch {
    return {
      completed: [],
      points: 0,
      achievements: [],
      games: 0
    };
  }
}

let data = loadData();

function saveData() {
  localStorage.setItem(STORAGE, JSON.stringify(data));
}

const difficulties = {
  easy: { name:"Fácil", min:40, max:45, points:100 },
  medium: { name:"Médio", min:34, max:39, points:150 },
  hard: { name:"Difícil", min:29, max:33, points:220 },
  extreme: { name:"Extremo", min:25, max:28, points:300 }
};

const modes = {
  classic:"Sudoku clássico",
  math:"Sudoku matemático"
};

let selectedMode = "classic";
let selectedDifficulty = "easy";
let currentStage = 1;
let currentPuzzle = null;
let solution = null;
let playerGrid = null;
let selectedCell = null;
let mathClues = {};
let mistakes = 0;
let pointsThisGame = 0;
let secondsLeft = 600;
let timerInterval = null;
let gameActive = false;

/* FASES: 200 POR MODO */

function stageKey(mode, difficulty, stage) {
  return `${mode}-${difficulty}-${stage}`;
}

function getCompletedCount(mode, difficulty) {
  return data.completed.filter(key =>
    key.startsWith(`${mode}-${difficulty}-`)
  ).length;
}

function getNextStage(mode, difficulty) {
  return Math.min(50, getCompletedCount(mode, difficulty) + 1);
}

document.querySelectorAll(".mode-choice").forEach(button => {
  button.onclick = () => {
    selectedMode = button.dataset.mode;
    $("difficultyChoices").hidden = false;
  };
});

/* GERADOR DE SUDOKU */

function randomInt(max) {
  return Math.floor(Math.random() * max);
}

function shuffle(array) {
  const result = [...array];

  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
}

function createSolution() {
  const base = 3;
  const side = 9;

  const pattern = (r, c) =>
    (base * (r % base) + Math.floor(r / base) + c) % side;

  const rows = shuffle([0,1,2]).flatMap(group =>
    shuffle([0,1,2]).map(row => group * 3 + row)
  );

  const cols = shuffle([0,1,2]).flatMap(group =>
    shuffle([0,1,2]).map(col => group * 3 + col)
  );

  const numbers = shuffle([1,2,3,4,5,6,7,8,9]);

  return rows.map(r =>
    cols.map(c => numbers[pattern(r,c)])
  );
}

function valid(grid, row, col, number) {
  for (let i = 0; i < 9; i++) {
    if (grid[row][i] === number) return false;
    if (grid[i][col] === number) return false;
  }

  const startRow = Math.floor(row / 3) * 3;
  const startCol = Math.floor(col / 3) * 3;

  for (let r = startRow; r < startRow + 3; r++) {
    for (let c = startCol; c < startCol + 3; c++) {
      if (grid[r][c] === number) return false;
    }
  }

  return true;
}

function candidates(grid, row, col) {
  return [1,2,3,4,5,6,7,8,9].filter(n =>
    valid(grid, row, col, n)
  );
}

function bestEmptyCell(grid) {
  let best = null;

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (grid[r][c] !== 0) continue;

      const options = candidates(grid, r, c);

      if (!best || options.length < best.options.length) {
        best = { r, c, options };
      }

      if (options.length <= 1) return best;
    }
  }

  return best;
}

function countSolutions(grid, limit = 2) {
  const cell = bestEmptyCell(grid);
  if (!cell) return 1;
  if (cell.options.length === 0) return 0;

  let total = 0;

  for (const n of cell.options) {
    grid[cell.r][cell.c] = n;
    total += countSolutions(grid, limit);
    grid[cell.r][cell.c] = 0;

    if (total >= limit) return total;
  }

  return total;
}

function generatePuzzle(difficulty, seed) {
  const range = difficulties[difficulty];
  const savedRandom = Math.random;

  let seedValue = seed >>> 0;
  Math.random = () => {
    seedValue = (seedValue * 1664525 + 1013904223) >>> 0;
    return seedValue / 4294967296;
  };

  try {
    const solved = createSolution();
    const puzzle = solved.map(row => [...row]);
    const positions = shuffle(
      Array.from({length:81}, (_,i) => i)
    );

    const target = range.min + randomInt(range.max - range.min + 1);

    for (const position of positions) {
      if (puzzle.flat().filter(Boolean).length <= target) break;

      const r = Math.floor(position / 9);
      const c = position % 9;
      const old = puzzle[r][c];

      puzzle[r][c] = 0;

      if (countSolutions(puzzle.map(row => [...row]), 2) !== 1) {
        puzzle[r][c] = old;
      }
    }

    return {
      puzzle,
      solution: solved
    };
  } finally {
    Math.random = savedRandom;
  }
}

/* OPERAÇÕES MATEMÁTICAS */

function createMathClue(answer) {
  const options = [];

  for (let a = 1; a <= 20; a++) {
    for (let b = 1; b <= 20; b++) {
      if (a + b === answer) {
        options.push(`${a} + ${b}`);
      }

      if (a - b === answer) {
        options.push(`${a} − ${b}`);
      }

      if (a * b === answer) {
        options.push(`${a} × ${b}`);
      }

      if (b !== 0 && a / b === answer) {
        options.push(`${a} ÷ ${b}`);
      }
    }
  }

  return options.length
    ? options[randomInt(options.length)]
    : `${answer} + 0`;
}

function createMathChallenges() {
  mathClues = {};

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (currentPuzzle[r][c] === 0) {
        mathClues[`${r}-${c}`] =
          createMathClue(solution[r][c]);
      }
    }
  }
}

/* ESCOLHER DIFICULDADE */

document.querySelectorAll(".difficulty").forEach(button => {
  button.onclick = () => {
    selectedDifficulty = button.dataset.difficulty;
    currentStage = getNextStage(selectedMode, selectedDifficulty);

    startGame();
  };
});

function startGame() {
  const seed =
    currentStage * 7919 +
    selectedDifficulty.length * 103 +
    (selectedMode === "math" ? 50000 : 1000);

  const generated = generatePuzzle(selectedDifficulty, seed);

  currentPuzzle = generated.puzzle;
  solution = generated.solution;
  playerGrid = currentPuzzle.map(row => [...row]);

  selectedCell = null;
  mistakes = 0;
  pointsThisGame = 0;
  secondsLeft = Number(timeLimit.value) * 60;
  gameActive = true;

  if (selectedMode === "math") {
    createMathChallenges();
  }

  $("stageTitle").textContent =
    `Fase ${String(currentStage).padStart(3,"0")}`;

  $("stageDescription").textContent =
    `${modes[selectedMode]} • ${difficulties[selectedDifficulty].name}`;

  $("game").className = `screen active ${boardSize.value}`;
  $("mathChallenge").hidden = selectedMode !== "math";

  $("gamePoints").textContent = "0 pontos";
  $("mistakes").textContent = "Erros: 0";
  $("gameMessage").textContent = "Selecione uma casa vazia.";

  renderBoard();
  renderNumberPad();
  updateMathChallenge();
  startTimer();

  showScreen("game");
}

/* TABULEIRO */

function renderBoard() {
  const board = $("board");
  board.innerHTML = "";

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const button = document.createElement("button");
      const value = playerGrid[r][c];

      button.className = "cell";
      button.textContent = value || "";

      const fixed = currentPuzzle[r][c] !== 0;

      if (fixed) {
        button.classList.add("fixed");
        button.disabled = true;
      }

      if (selectedCell?.r === r && selectedCell?.c === c) {
        button.classList.add("selected");
      }

      if (c === 2 || c === 5) {
        button.style.borderRight = "2px solid var(--primary)";
      }

      if (r === 2 || r === 5) {
        button.style.borderBottom = "2px solid var(--primary)";
      }

      if (!fixed) {
        button.onclick = () => {
          selectedCell = {r,c};
          renderBoard();
          updateMathChallenge();
        };
      }

      board.appendChild(button);
    }
  }
}

/* TECLADO */

function renderNumberPad() {
  const pad = $("numberPad");
  pad.innerHTML = "";

  for (let n = 1; n <= 9; n++) {
    const button = document.createElement("button");
    button.textContent = n;
    button.onclick = () => enterNumber(n);
    pad.appendChild(button);
  }
}

function updateMathChallenge() {
  if (selectedMode !== "math") return;

  if (!selectedCell) {
    $("mathChallenge").textContent =
      "Selecione uma casa vazia para ver sua operação.";
    return;
  }

  const key = `${selectedCell.r}-${selectedCell.c}`;
  $("mathChallenge").textContent =
    `Resolva: ${mathClues[key]}`;
}

function enterNumber(number) {
  if (!gameActive) return;

  if (!selectedCell) {
    $("gameMessage").textContent =
      "Selecione uma casa vazia primeiro.";
    return;
  }

  const {r,c} = selectedCell;

  if (currentPuzzle[r][c] !== 0) return;

  if (selectedMode === "math") {
    if (number !== solution[r][c]) {
      mistakes++;
      $("mistakes").textContent = `Erros: ${mistakes}`;
      $("gameMessage").textContent =
        "Resposta incorreta. Tente novamente.";
      return;
    }
  }

  playerGrid[r][c] = number;
  $("gameMessage").textContent = "Número preenchido.";

  renderBoard();
  updateMathChallenge();

  if (isBoardComplete()) {
    finishGame();
  }
}

function isBoardComplete() {
  return playerGrid.every(row => row.every(value => value !== 0));
}

/* APAGAR */

$("eraseBtn").onclick = () => {
  if (!selectedCell || !gameActive) return;

  const {r,c} = selectedCell;

  if (currentPuzzle[r][c] !== 0) return;

  playerGrid[r][c] = 0;
  renderBoard();
  updateMathChallenge();
};

/* CONFERIR */

$("checkBtn").onclick = () => {
  if (!gameActive) return;

  let empty = false;
  let wrong = false;

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (playerGrid[r][c] === 0) empty = true;
      else if (playerGrid[r][c] !== solution[r][c]) wrong = true;
    }
  }

  if (empty) {
    $("gameMessage").textContent =
      "Ainda existem casas vazias.";
  } else if (wrong) {
    $("gameMessage").textContent =
      "Existem números incorretos.";
  } else {
    finishGame();
  }
};

/* CRONÔMETRO */

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;

  return `${String(minutes).padStart(2,"0")}:${String(remaining).padStart(2,"0")}`;
}

function startTimer() {
  clearInterval(timerInterval);

  $("timer").textContent = formatTime(secondsLeft);

  timerInterval = setInterval(() => {
    if (!gameActive) return;

    secondsLeft--;
    $("timer").textContent = formatTime(secondsLeft);

    if (secondsLeft <= 0) {
      endByTime();
    }
  }, 1000);
}

function stopTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
}

function endByTime() {
  gameActive = false;
  stopTimer();

  $("resultTitle").textContent = "Tempo encerrado!";
  $("resultDescription").textContent =
    "O tempo da partida terminou. Você pode tentar novamente.";
  $("resultPoints").textContent = "Nenhum ponto foi adicionado.";
  $("nextBtn").hidden = true;

  showScreen("result");
}

/* PONTUAÇÃO E CONCLUSÃO */

function finishGame() {
  if (!gameActive) return;

  gameActive = false;
  stopTimer();

  const base = difficulties[selectedDifficulty].points;
  const timeBonus = Math.floor(secondsLeft / 10);
  const mistakePenalty = mistakes * 5;

  pointsThisGame = Math.max(
    10,
    base + timeBonus - mistakePenalty
  );

  const key = stageKey(
    selectedMode,
    selectedDifficulty,
    currentStage
  );

  if (!data.completed.includes(key)) {
    data.completed.push(key);
  }

  data.points += pointsThisGame;
  data.games++;

  saveData();
  checkAchievements();

  $("resultTitle").textContent = "Fase concluída!";
  $("resultDescription").textContent =
    `${modes[selectedMode]} • ${difficulties[selectedDifficulty].name}`;

  $("resultPoints").textContent =
    `Você ganhou ${pointsThisGame} pontos!`;

  $("nextBtn").hidden = currentStage >= 50;

  updateHomeProgress();
  showScreen("result");
}

/* PRÓXIMA FASE */

$("nextBtn").onclick = () => {
  currentStage++;

  if (currentStage > 50) {
    showScreen("home");
    return;
  }

  startGame();
};

$("resultHomeBtn").onclick = () => {
  updateHomeProgress();
  showScreen("home");
};

/* RECOMEÇAR */

$("restartBtn").onclick = () => {
  if (!gameActive) {
    startGame();
    return;
  }

  if (confirm("Deseja reiniciar esta partida?")) {
    startGame();
  }
};

$("exitBtn").onclick = () => {
  if (gameActive && !confirm("Deseja sair desta partida?")) return;

  gameActive = false;
  stopTimer();
  updateHomeProgress();
  showScreen("home");
};

/* CONQUISTAS */

const achievementDefinitions = [
  {
    id:"first",
    title:"Primeiro desafio",
    description:"Conclua sua primeira fase.",
    condition:() => data.completed.length >= 1
  },
  {
    id:"five",
    title:"Persistência",
    description:"Conclua cinco fases.",
    condition:() => data.completed.length >= 5
  },
  {
    id:"ten",
    title:"Mente afiada",
    description:"Conclua dez fases.",
    condition:() => data.completed.length >= 10
  },
  {
    id:"classic",
    title:"Clássico dominado",
    description:"Conclua uma fase clássica.",
    condition:() => data.completed.some(k => k.startsWith("classic-"))
  },
  {
    id:"math",
    title:"Raciocínio matemático",
    description:"Conclua uma fase matemática.",
    condition:() => data.completed.some(k => k.startsWith("math-"))
  },
  {
    id:"points",
    title:"Colecionador de pontos",
    description:"Acumule 1.000 pontos.",
    condition:() => data.points >= 1000
  }
];

function checkAchievements() {
  achievementDefinitions.forEach(item => {
    if (
      item.condition() &&
      !data.achievements.includes(item.id)
    ) {
      data.achievements.push(item.id);
    }
  });

  saveData();
}

function renderAchievements() {
  const list = $("achievementList");
  list.innerHTML = "";

  achievementDefinitions.forEach(item => {
    const unlocked = data.achievements.includes(item.id);

    const card = document.createElement("div");
    card.className = `achievement ${unlocked ? "" : "locked"}`;

    const title = document.createElement("strong");
    title.textContent = `${unlocked ? "✓ " : "🔒 "}${item.title}`;

    const description = document.createElement("p");
    description.textContent = item.description;

    card.append(title, description);
    list.appendChild(card);
  });
}

/* PROGRESSO */

function updateHomeProgress() {
  const total = data.completed.length;
  const percentage = total / 400 * 100;

  $("progressText").textContent =
    `${total} de 400 fases concluídas`;

  $("progressBar").style.width = `${percentage}%`;
  $("pointsText").textContent = `${data.points} pontos`;
}

updateHomeProgress();
