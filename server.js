const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

// Serve static files from the 'public' directory
app.use(express.static(path.join(__dirname, 'public')));

// Store active rooms
// Key: roomCode (4-digit string)
// Value: room object
const rooms = {};

// Helper to generate a unique 4-digit room code
function generateRoomCode() {
  let code;
  do {
    code = Math.floor(1000 + Math.random() * 9000).toString();
  } while (rooms[code]);
  return code;
}

// Socket.io Connection Handler
io.on('connection', (socket) => {
  console.log(`User connected: ${socket.id}`);

  // 1. Create Room
  socket.on('create-room', ({ creatorName, questions }) => {
    if (!creatorName || !questions || !Array.isArray(questions) || questions.length === 0) {
      socket.emit('error-msg', { message: 'Invalid room creation data.' });
      return;
    }

    const roomCode = generateRoomCode();
    rooms[roomCode] = {
      code: roomCode,
      creatorSocketId: socket.id,
      creatorName: creatorName,
      partnerSocketId: null,
      partnerName: null,
      questions: questions, // Array of { question, options, correctIndex }
      currentQuestionIndex: 0,
      status: 'lobby', // 'lobby', 'playing', 'reveal', 'results'
      timeLeft: 20,
      timerInterval: null,
      revealTimeout: null,
      answers: {}, // Maps questionIndex to { creatorChoice, partnerChoice }
      scores: {
        matches: 0, // Number of times partner matched the correct answer
        totalQuestions: questions.length
      }
    };

    socket.join(roomCode);
    socket.roomCode = roomCode;
    socket.isCreator = true;

    socket.emit('room-created', {
      roomCode,
      questionsCount: questions.length
    });
    console.log(`Room created: ${roomCode} by ${creatorName}`);
  });

  // 2. Join Room
  socket.on('join-room', ({ partnerName, roomCode }) => {
    const room = rooms[roomCode];

    if (!room) {
      socket.emit('error-msg', { message: 'Room not found. Please check the code.' });
      return;
    }

    if (room.partnerSocketId) {
      socket.emit('error-msg', { message: 'Room is already full.' });
      return;
    }

    if (room.status !== 'lobby') {
      socket.emit('error-msg', { message: 'Game has already started in this room.' });
      return;
    }

    room.partnerSocketId = socket.id;
    room.partnerName = partnerName;

    socket.join(roomCode);
    socket.roomCode = roomCode;
    socket.isCreator = false;

    // Notify creator that partner has joined
    io.to(room.creatorSocketId).emit('partner-joined', {
      partnerName: partnerName
    });

    // Send join success to partner
    socket.emit('join-success', {
      roomCode,
      creatorName: room.creatorName,
      questionsCount: room.questions.length
    });

    console.log(`User ${partnerName} joined room ${roomCode}`);
  });

  // 3. Start Game
  socket.on('start-game', () => {
    const roomCode = socket.roomCode;
    const room = rooms[roomCode];

    if (!room || !socket.isCreator) {
      socket.emit('error-msg', { message: 'Only the host can start the game.' });
      return;
    }

    if (!room.partnerSocketId) {
      socket.emit('error-msg', { message: 'Wait for your partner to join before starting!' });
      return;
    }

    room.status = 'playing';
    room.currentQuestionIndex = 0;
    room.answers = {};
    room.scores.matches = 0;

    io.to(roomCode).emit('game-started');
    sendQuestion(roomCode);
  });

  // 4. Submit Answer
  socket.on('submit-answer', ({ choiceIndex }) => {
    const roomCode = socket.roomCode;
    const room = rooms[roomCode];

    if (!room || room.status !== 'playing') {
      return;
    }

    const qIndex = room.currentQuestionIndex;
    if (!room.answers[qIndex]) {
      room.answers[qIndex] = { creatorChoice: null, partnerChoice: null };
    }

    if (socket.isCreator) {
      room.answers[qIndex].creatorChoice = choiceIndex;
      io.to(roomCode).emit('player-answered', { playerType: 'creator' });
    } else {
      room.answers[qIndex].partnerChoice = choiceIndex;
      io.to(roomCode).emit('player-answered', { playerType: 'partner' });
    }
  });

  // 5. Restart Game
  socket.on('restart-game', () => {
    const roomCode = socket.roomCode;
    const room = rooms[roomCode];

    if (!room || !socket.isCreator) {
      socket.emit('error-msg', { message: 'Only the host can restart the game.' });
      return;
    }

    room.status = 'playing';
    room.currentQuestionIndex = 0;
    room.answers = {};
    room.scores.matches = 0;

    io.to(roomCode).emit('game-restarted');
    sendQuestion(roomCode);
  });

  // 6. Disconnect Handler
  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.id}`);
    const roomCode = socket.roomCode;
    const room = rooms[roomCode];

    if (room) {
      // Clear any running timers
      if (room.timerInterval) clearInterval(room.timerInterval);
      if (room.revealTimeout) clearTimeout(room.revealTimeout);

      if (socket.isCreator) {
        // Host left: notify partner and clean up room
        io.to(roomCode).emit('partner-disconnected', { message: 'The game creator has disconnected. Room closed.' });
        delete rooms[roomCode];
        console.log(`Room ${roomCode} deleted because host disconnected.`);
      } else {
        // Partner left: notify host, reset room to lobby status
        room.partnerSocketId = null;
        room.partnerName = null;
        room.status = 'lobby';
        io.to(room.creatorSocketId).emit('partner-disconnected', { message: 'Your partner has disconnected. Returning to lobby.' });
        console.log(`Partner disconnected from room ${roomCode}. Room returned to lobby.`);
      }
    }
  });
});

// Helper: Send current question to both clients and start countdown
function sendQuestion(roomCode) {
  const room = rooms[roomCode];
  if (!room) return;

  const currentQ = room.questions[room.currentQuestionIndex];
  room.timeLeft = 20;
  room.status = 'playing';

  // Clear any existing timer
  if (room.timerInterval) clearInterval(room.timerInterval);

  // Broadcast new question
  io.to(roomCode).emit('new-question', {
    question: currentQ.question,
    options: currentQ.options,
    questionIndex: room.currentQuestionIndex,
    totalQuestions: room.questions.length,
    timeLeft: room.timeLeft
  });

  // Start 20-second timer
  room.timerInterval = setInterval(() => {
    room.timeLeft--;
    io.to(roomCode).emit('timer-update', { timeLeft: room.timeLeft });

    if (room.timeLeft <= 0) {
      clearInterval(room.timerInterval);
      room.timerInterval = null;
      revealAnswer(roomCode);
    }
  }, 1000);
}

// Helper: Reveal answers, update score, and schedule next step
function revealAnswer(roomCode) {
  const room = rooms[roomCode];
  if (!room) return;

  room.status = 'reveal';
  const qIndex = room.currentQuestionIndex;
  const currentQ = room.questions[qIndex];

  // If players did not answer, default them to null
  if (!room.answers[qIndex]) {
    room.answers[qIndex] = { creatorChoice: null, partnerChoice: null };
  }
  const creatorChoice = room.answers[qIndex].creatorChoice;
  const partnerChoice = room.answers[qIndex].partnerChoice;

  // The correct answer is based on "the one who sent the link" (the creator's real-time choice)
  const correctIndex = creatorChoice;

  // Check if partner matched the creator's choice (and creator actually answered)
  let matched = false;
  if (creatorChoice !== null && partnerChoice !== null && partnerChoice === creatorChoice) {
    room.scores.matches++;
    matched = true;
  }

  // Broadcast results for this question
  io.to(roomCode).emit('reveal-answer', {
    correctIndex,
    creatorChoice,
    partnerChoice,
    matched,
    scores: room.scores
  });

  // Wait 5 seconds, then transition
  room.revealTimeout = setTimeout(() => {
    room.currentQuestionIndex++;

    if (room.currentQuestionIndex < room.questions.length) {
      // Send next question
      sendQuestion(roomCode);
    } else {
      // Game Over
      room.status = 'results';
      const matchPercentage = Math.round((room.scores.matches / room.questions.length) * 100);
      io.to(roomCode).emit('game-over', {
        scores: room.scores,
        matchPercentage
      });
      console.log(`Game Over in Room ${roomCode}. Match Rate: ${matchPercentage}%`);
    }
  }, 5000);
}

// Start Server
server.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
