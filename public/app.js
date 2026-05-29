// Initialize Socket.io Connection
const socket = io("https://friendly-quiz.onrender.com");

// Application State
let appState = {
  userName: '',
  roomCode: '',
  isCreator: false,
  questions: [], // Used on creation screen
  currentQuestion: null,
  scores: { matches: 0, totalQuestions: 0 }
};

// Web Audio API Sound Synthesizer
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function playSound(type) {
  // Check if AudioContext is suspended (browser autoplay policy)
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }

  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.connect(gain);
  gain.connect(audioCtx.destination);

  const now = audioCtx.currentTime;

  if (type === 'tick') {
    // Short high pitched click
    osc.type = 'sine';
    osc.frequency.setValueAtTime(600, now);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.start(now);
    osc.stop(now + 0.05);
  } 
  else if (type === 'correct') {
    // Happy double beep (chime)
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(523.25, now); // C5
    osc.frequency.setValueAtTime(659.25, now + 0.1); // E5
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.start(now);
    osc.stop(now + 0.35);
  } 
  else if (type === 'incorrect') {
    // Low buzzer sound
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.linearRampToValueAtTime(110, now + 0.4);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc.start(now);
    osc.stop(now + 0.4);
  } 
  else if (type === 'gameover') {
    // Magical arpeggio
    const notes = [261.63, 329.63, 392.00, 523.25]; // C4, E4, G4, C5
    notes.forEach((freq, idx) => {
      const noteOsc = audioCtx.createOscillator();
      const noteGain = audioCtx.createGain();
      noteOsc.connect(noteGain);
      noteGain.connect(audioCtx.destination);
      noteOsc.type = 'sine';
      noteOsc.frequency.setValueAtTime(freq, now + idx * 0.15);
      noteGain.gain.setValueAtTime(0.1, now + idx * 0.15);
      noteGain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.15 + 0.4);
      noteOsc.start(now + idx * 0.15);
      noteOsc.stop(now + idx * 0.15 + 0.45);
    });
  }
}

// Template Questions Data
const templateQuestions = [
  {
    question: "What is my absolute favorite comfort food?",
    options: ["Pizza / Pasta", "Sushi / Asian", "Burgers & Fries", "Tacos / Mexican"]
  },
  {
    question: "Where is my ultimate dream travel destination?",
    options: ["Japan (Tokyo & Kyoto)", "Italy (Amalfi Coast)", "Paris, France", "Bali, Indonesia"]
  },
  {
    question: "What is my biggest pet peeve?",
    options: ["Chewing loudly", "People being late", "Slow internet connection", "Messy / disorganized rooms"]
  },
  {
    question: "If I could have any superpower, what would I choose?",
    options: ["Teleportation", "Time Travel", "Mind Reading", "Invisibility"]
  },
  {
    question: "What is my go-to movie or show genre?",
    options: ["Comedy / Sitcoms", "Sci-Fi / Fantasy / Action", "Horror / Psychological Thrillers", "Romantic Comedies / Drama"]
  }
];

// Floating Hearts Background System
function initHeartParticles() {
  const container = document.getElementById('particle-container');
  const heartIcons = ['❤️', '💖', '💕', '💗', '💓', '💘'];
  
  setInterval(() => {
    // Only spawn if tab is active to preserve resources
    if (document.hidden) return;

    const heart = document.createElement('div');
    heart.className = 'particle-heart';
    heart.innerText = heartIcons[Math.floor(Math.random() * heartIcons.length)];
    
    // Random position and scaling
    const size = Math.random() * 16 + 12; // 12px to 28px
    const left = Math.random() * 100; // 0% to 100%
    const duration = Math.random() * 5 + 6; // 6s to 11s
    const delay = Math.random() * 2;
    
    heart.style.fontSize = `${size}px`;
    heart.style.left = `${left}%`;
    heart.style.animationDuration = `${duration}s`;
    heart.style.animationDelay = `${delay}s`;
    
    container.appendChild(heart);
    
    // Remove heart after animation ends
    setTimeout(() => {
      heart.remove();
    }, (duration + delay) * 1000);
  }, 700);
}

// DOM Navigator Helper
function showScreen(screenId) {
  document.querySelectorAll('.screen').forEach(screen => {
    screen.classList.remove('active');
  });
  const activeScreen = document.getElementById(screenId);
  if (activeScreen) {
    activeScreen.classList.add('active');
  }
}

// Setup Event Listeners on Load
document.addEventListener('DOMContentLoaded', () => {
  initHeartParticles();

  // Screen Navigation Handlers
  document.getElementById('btn-go-to-create').addEventListener('click', () => {
    appState.isCreator = true;
    // Set up default blank templates or state
    appState.questions = [];
    renderQuestionBuilder();
    showScreen('create-screen');
  });

  document.getElementById('btn-go-to-join').addEventListener('click', () => {
    appState.isCreator = false;
    showScreen('join-screen');
  });

  // Back Button Handlers
  document.querySelectorAll('.btn-back').forEach(btn => {
    btn.addEventListener('click', () => {
      showScreen('welcome-screen');
    });
  });

  // Load Template Questions
  document.getElementById('btn-load-templates').addEventListener('click', () => {
    // Deep clone template questions
    appState.questions = JSON.parse(JSON.stringify(templateQuestions));
    renderQuestionBuilder();
  });

  // Add Custom Question
  document.getElementById('btn-add-custom-question').addEventListener('click', () => {
    appState.questions.push({
      question: '',
      options: ['', '', '', '']
    });
    renderQuestionBuilder();
    
    // Scroll to the bottom of the container
    const scrollContainer = document.querySelector('#create-screen .scroll-content');
    setTimeout(() => {
      scrollContainer.scrollTop = scrollContainer.scrollHeight;
    }, 50);
  });

  // Create Room Submit
  document.getElementById('btn-submit-room').addEventListener('click', () => {
    const nameInput = document.getElementById('creator-name-input').value.trim();
    if (!nameInput) {
      alert("Please enter your name.");
      return;
    }

    if (appState.questions.length === 0) {
      alert("Please add at least one question to your quiz.");
      return;
    }

    // Validate questions and inputs
    const validatedQuestions = [];
    const questionCards = document.querySelectorAll('.question-builder-card');
    
    for (let i = 0; i < questionCards.length; i++) {
      const card = questionCards[i];
      const qText = card.querySelector('.q-text-input').value.trim();
      if (!qText) {
        alert(`Question #${i + 1} has empty text.`);
        return;
      }

      const optInputs = card.querySelectorAll('.opt-text-input');
      const options = [];
      for (let j = 0; j < optInputs.length; j++) {
        const val = optInputs[j].value.trim();
        if (!val) {
          alert(`Option ${String.fromCharCode(65 + j)} of Question #${i + 1} is empty.`);
          return;
        }
        options.push(val);
      }

      validatedQuestions.push({
        question: qText,
        options
      });
    }

    appState.userName = nameInput;
    appState.questions = validatedQuestions;

    // Emit socket event to create room
    socket.emit('create-room', {
      creatorName: appState.userName,
      questions: appState.questions
    });
  });

  // Join Room Submit
  document.getElementById('btn-join-room').addEventListener('click', () => {
    const nameInput = document.getElementById('partner-name-input').value.trim();
    const codeInput = document.getElementById('room-code-input').value.trim();

    if (!nameInput) {
      alert("Please enter your name.");
      return;
    }
    if (!codeInput || codeInput.length !== 4) {
      alert("Please enter a valid 4-digit room code.");
      return;
    }

    appState.userName = nameInput;
    appState.roomCode = codeInput;

    socket.emit('join-room', {
      partnerName: nameInput,
      roomCode: codeInput
    });
  });

  // Copy Code Button
  document.getElementById('btn-copy-code').addEventListener('click', () => {
    const code = document.getElementById('lobby-code').innerText;
    if (code && code !== '----') {
      const shareText = `Let's play TwoHearts Quiz! Join my game with room code: ${code}\nLink: ${window.location.origin}`;
      navigator.clipboard.writeText(shareText).then(() => {
        const copyBtn = document.getElementById('btn-copy-code');
        copyBtn.innerText = "✓ Copied Link!";
        setTimeout(() => {
          copyBtn.innerHTML = "<span>🔗</span> Copy Link / Code";
        }, 2000);
      }).catch(err => {
        alert(`Room Code: ${code}`);
      });
    }
  });

  // Host Starts Game
  document.getElementById('btn-start-game').addEventListener('click', () => {
    socket.emit('start-game');
  });

  // Restart Game Handler
  document.getElementById('btn-restart-game').addEventListener('click', () => {
    socket.emit('restart-game');
  });

  // Return Home Handler
  document.getElementById('btn-return-home').addEventListener('click', () => {
    showScreen('welcome-screen');
    // Reset state
    appState = {
      userName: '',
      roomCode: '',
      isCreator: false,
      questions: [],
      currentQuestion: null,
      scores: { matches: 0, totalQuestions: 0 }
    };
  });
});

// Render the Questions list builder UI
function renderQuestionBuilder() {
  const container = document.getElementById('questions-list-container');
  container.innerHTML = '';

  if (appState.questions.length === 0) {
    container.innerHTML = `
      <div class="text-center" style="padding: 30px 10px;">
        <p>No questions added yet. Load templates or add your own custom questions below!</p>
      </div>
    `;
    return;
  }

  appState.questions.forEach((q, qIdx) => {
    const card = document.createElement('div');
    card.className = 'question-builder-card';
    card.dataset.index = qIdx;

    card.innerHTML = `
      <button class="btn-remove-question" onclick="removeQuestion(${qIdx})">✕</button>
      <span class="builder-num">Question #${qIdx + 1}</span>
      <div class="input-group" style="margin-bottom: 12px;">
        <input type="text" class="q-text-input" placeholder="e.g. What is my favorite food?" value="${escapeHtml(q.question)}" onchange="updateQuestionText(${qIdx}, this.value)">
      </div>
      <span class="section-label">Options</span>
      <div class="builder-options-container">
        ${q.options.map((opt, optIdx) => `
          <div class="option-builder-row">
            <span style="font-weight: 600; color: var(--secondary-color); margin-right: 8px; font-size: 0.95rem;">
              ${String.fromCharCode(65 + optIdx)}
            </span>
            <input type="text" class="opt-text-input" placeholder="Option ${String.fromCharCode(65 + optIdx)}" value="${escapeHtml(opt)}" onchange="updateOptionText(${qIdx}, ${optIdx}, this.value)">
          </div>
        `).join('')}
      </div>
    `;
    container.appendChild(card);
  });
}

// Global functions for inline builders
window.removeQuestion = function(index) {
  appState.questions.splice(index, 1);
  renderQuestionBuilder();
};

window.updateQuestionText = function(index, value) {
  appState.questions[index].question = value;
};

window.updateOptionText = function(qIndex, optIndex, value) {
  appState.questions[qIndex].options[optIndex] = value;
};

// correctIndex is no longer updated during room setup

function escapeHtml(text) {
  if (!text) return '';
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// ==========================================
// SOCKET EVENT HANDLERS
// ==========================================

// Error Notification
socket.on('error-msg', ({ message }) => {
  alert(message);
});

// Room Created (For Host)
socket.on('room-created', ({ roomCode }) => {
  appState.roomCode = roomCode;
  appState.isCreator = true;

  document.getElementById('lobby-code').innerText = roomCode;
  document.getElementById('lobby-creator-name').innerText = `${appState.userName} (You)`;
  document.getElementById('lobby-partner-name').innerText = "Waiting for partner...";
  document.getElementById('lobby-partner-tag').innerText = "Offline";
  
  const partnerSlot = document.getElementById('slot-partner');
  partnerSlot.className = "player-slot waiting";

  document.getElementById('lobby-status-msg').innerText = "Share the room code to start playing!";
  
  const startBtn = document.getElementById('btn-start-game');
  startBtn.style.display = 'block';
  startBtn.disabled = true;

  showScreen('lobby-screen');
});

// Partner Joined (For Host)
socket.on('partner-joined', ({ partnerName }) => {
  const partnerSlot = document.getElementById('slot-partner');
  partnerSlot.className = "player-slot connected";
  
  document.getElementById('lobby-partner-name').innerText = partnerName;
  document.getElementById('lobby-partner-tag').innerText = "Lobby";
  document.getElementById('lobby-status-msg').innerText = `${partnerName} joined! You can now start the game.`;

  document.getElementById('btn-start-game').disabled = false;
  
  // Synthesize soft alert sound when partner joins
  playSound('correct');
});

// Join Success (For Partner)
socket.on('join-success', ({ roomCode, creatorName }) => {
  appState.roomCode = roomCode;
  appState.isCreator = false;

  document.getElementById('lobby-code').innerText = roomCode;
  document.getElementById('lobby-creator-name').innerText = creatorName;
  
  const creatorSlot = document.getElementById('slot-creator');
  creatorSlot.className = "player-slot connected";

  document.getElementById('lobby-partner-name').innerText = `${appState.userName} (You)`;
  document.getElementById('lobby-partner-tag').innerText = "Ready";

  const partnerSlot = document.getElementById('slot-partner');
  partnerSlot.className = "player-slot active";

  document.getElementById('lobby-status-msg').innerText = `Waiting for ${creatorName} to start the game...`;

  // Hide the Start button since only creator can start
  const startBtn = document.getElementById('btn-start-game');
  startBtn.style.display = 'none';

  showScreen('lobby-screen');
});

// Partner Disconnected (Either Player)
socket.on('partner-disconnected', ({ message }) => {
  alert(message);
  if (appState.isCreator) {
    // Reset lobby partner slot to waiting
    document.getElementById('lobby-partner-name').innerText = "Waiting for partner...";
    document.getElementById('lobby-partner-tag').innerText = "Offline";
    
    const partnerSlot = document.getElementById('slot-partner');
    partnerSlot.className = "player-slot waiting";
    
    document.getElementById('btn-start-game').disabled = true;
    document.getElementById('lobby-status-msg').innerText = "Waiting for partner to re-join...";
    showScreen('lobby-screen');
  } else {
    // Go home since creator left and room is deleted
    showScreen('welcome-screen');
  }
});

// Game Started
socket.on('game-started', () => {
  showScreen('game-screen');
});

// Game Restarted
socket.on('game-restarted', () => {
  showScreen('game-screen');
});

// New Question Setup
socket.on('new-question', ({ question, options, questionIndex, totalQuestions, timeLeft }) => {
  // Update Question Counter
  document.getElementById('game-q-tracker').innerText = `Question ${questionIndex + 1} of ${totalQuestions}`;
  
  // Update Question Text
  document.getElementById('game-question-text').innerText = question;

  // Clear options grid and render new options
  const grid = document.getElementById('game-options-grid');
  grid.innerHTML = '';

  options.forEach((optText, optIdx) => {
    const btn = document.createElement('button');
    btn.className = 'btn btn-option';
    btn.innerHTML = `
      <span style="font-weight: 800; color: var(--primary-color); margin-right: 12px;">
        ${String.fromCharCode(65 + optIdx)}
      </span> 
      ${escapeHtml(optText)}
    `;
    
    btn.addEventListener('click', () => {
      // Toggle selection in UI
      document.querySelectorAll('.btn-option').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      
      // Submit option to server (can be changed anytime before timer expires)
      socket.emit('submit-answer', { choiceIndex: optIdx });
    });

    grid.appendChild(btn);
  });

  // Reset statuses dots
  const creatorDot = document.getElementById('status-creator-answered');
  const partnerDot = document.getElementById('status-partner-answered');
  creatorDot.className = 'status-indicator';
  partnerDot.className = 'status-indicator';

  // Handle timer update
  updateTimerUI(timeLeft);

  // Transition back to game screen if currently in reveal state
  showScreen('game-screen');
});

// Timer Updates from Server
socket.on('timer-update', ({ timeLeft }) => {
  updateTimerUI(timeLeft);
  if (timeLeft > 0 && timeLeft <= 5) {
    // Gentle warning tick-tock for the last 5 seconds
    playSound('tick');
  }
});

// Helper: Calculate circular timer progress
function updateTimerUI(timeLeft) {
  const secondsEl = document.getElementById('game-timer-seconds');
  if (secondsEl) secondsEl.innerText = timeLeft;

  const progressEl = document.getElementById('timer-progress');
  if (progressEl) {
    // Circumference of our circle is ~283px (r=45)
    // Formula for offset: (283 * (20 - timeLeft)) / 20
    const circumference = 282.74; 
    const percentageLeft = timeLeft / 20;
    const offset = circumference * (1 - percentageLeft);
    progressEl.style.strokeDashoffset = offset;
    
    // Add pulsing colors as time runs low
    if (timeLeft <= 5) {
      progressEl.style.stroke = '#ef4444'; // red
    } else {
      progressEl.style.stroke = 'var(--primary-color)';
    }
  }
}

// Live Update: Player Answered Status
socket.on('player-answered', ({ playerType }) => {
  const elId = playerType === 'creator' ? 'status-creator-answered' : 'status-partner-answered';
  const element = document.getElementById(elId);
  if (element) {
    element.classList.add('answered');
  }
});

// Reveal Phase
socket.on('reveal-answer', ({ correctIndex, creatorChoice, partnerChoice, matched, scores }) => {
  // Update scoreboard
  appState.scores = scores;
  document.getElementById('game-live-score').innerText = `Matches: ${scores.matches}`;

  // Get options text values
  const optionButtons = document.querySelectorAll('.btn-option');
  
  // Pre-fill Reveal Screen information
  const correctText = correctIndex !== null && optionButtons[correctIndex] ? optionButtons[correctIndex].innerText.substring(2).trim() : 'No Answer (Timed Out)';
  document.getElementById('reveal-correct-option').innerText = correctText;

  const getChoiceText = (index) => {
    if (index === null) return "No answer";
    if (optionButtons[index]) {
      return optionButtons[index].innerText.substring(2).trim();
    }
    return "Unknown";
  };

  const cText = getChoiceText(creatorChoice);
  const pText = getChoiceText(partnerChoice);

  document.getElementById('reveal-creator-choice').innerText = cText;
  document.getElementById('reveal-partner-choice').innerText = pText;

  // Reveal Match result
  const banner = document.getElementById('reveal-result-banner');
  const heart = document.getElementById('reveal-heart-anim');

  if (matched) {
    banner.innerText = "Match! ❤️";
    banner.className = "reveal-result-banner show match";
    heart.innerText = "💖";
    heart.className = "reveal-vs-heart animate-heart";
    
    // Play happy chime sound
    playSound('correct');
  } else {
    banner.innerText = "Mismatch 💔";
    banner.className = "reveal-result-banner show mismatch";
    heart.innerText = "💔";
    heart.className = "reveal-vs-heart";
    
    // Play error buzz sound
    playSound('incorrect');
  }

  showScreen('reveal-screen');
});

// Game Over (Final Scoreboard)
socket.on('game-over', ({ scores, matchPercentage }) => {
  appState.scores = scores;

  // Set visual score
  document.getElementById('results-percentage').innerText = `${matchPercentage}%`;
  
  // Circle Animation for Results Meter
  const circle = document.getElementById('meter-progress-circle');
  if (circle) {
    const circumference = 251.2; // r=40
    const offset = circumference * (1 - (matchPercentage / 100));
    // Wait slightly for screen transition, then fill
    setTimeout(() => {
      circle.style.strokeDashoffset = offset;
    }, 400);
  }

  // Romantic status heading and summary
  let heading = "Soulmates! ❤️";
  let summary = `Incredible! You matched on ${scores.matches} out of ${scores.totalQuestions} questions. You're completely in sync!`;

  if (matchPercentage === 100) {
    heading = "Perfect Match! 💍";
    summary = `Flawless! You matched on all ${scores.matches} questions. You know each other inside out!`;
  } else if (matchPercentage >= 70) {
    heading = "Two Peas in a Pod! 🌹";
    summary = `Wonderful! You matched on ${scores.matches} out of ${scores.totalQuestions} questions. You're beautiful together.`;
  } else if (matchPercentage >= 40) {
    heading = "Work in Progress! 🌱";
    summary = `Pretty good! You matched on ${scores.matches} out of ${scores.totalQuestions} questions. Keep learning about each other.`;
  } else {
    heading = "Opposites Attract! ⚡";
    summary = `You only matched on ${scores.matches} out of ${scores.totalQuestions} questions. Time to plan a date night to catch up!`;
  }

  document.getElementById('results-heading').innerText = heading;
  document.getElementById('results-summary-text').innerText = summary;

  // Restart button visibility (only creator can trigger restart)
  const restartBtn = document.getElementById('btn-restart-game');
  if (appState.isCreator) {
    restartBtn.style.display = 'block';
  } else {
    restartBtn.style.display = 'none';
  }

  // Play fanfare
  playSound('gameover');

  showScreen('results-screen');
});
