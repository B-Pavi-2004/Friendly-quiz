# TwoHearts Quiz — Real-Time couples game

TwoHearts is a premium, real-time quiz application designed specifically for couples to test how well they know each other. Built using a modern dark-romantic glassmorphic theme, it features live synchronization, a 20-second timer, template and custom questions, and synthesizes audio chimes directly in the browser!

## 🚀 Quick Start

1. **Install Dependencies** (if you haven't already):
   ```bash
   npm install
   ```

2. **Start the Game Server**:
   ```bash
   npm start
   ```
   *The server runs locally at `http://localhost:3000`.*

3. **Open the Game**:
   - Open your web browser and go to `http://localhost:3000`.
   - To test multiplayer coordination locally, open a second browser window (such as an **Incognito window**) at `http://localhost:3000`.

## 🎮 How to Play

1. **Partner A (The Host/Creator)**:
   - Click **Create a Quiz Room**.
   - Enter your name.
   - Click **Load 5 Fun Templates** to quickly fill the quiz with cute preset couples questions, or click **Add Custom Question** to write your own questions and choices.
   - For each question, select the circular heart radio button next to **your choice** (this serves as the "correct" answer key for the game).
   - Click **Create Room & Get Code**. You will enter the Lobby and see a 4-digit Room Code (e.g., `1234`).

2. **Partner B (The Partner/Joiner)**:
   - Click **Join Existing Room** on the homepage.
   - Enter your name and the 4-digit Room Code.
   - Click **Enter Quiz Lobby**.

3. **The Game**:
   - Once Partner B joins, Partner A's screen will enable the **Start Game** button.
   - Partner A clicks **Start Game**.
   - For each question, both players have a synchronized **20-second timer** to make their selection.
   - Once both players submit their selection, the timer finishes early and transitions to the **Reveal Phase**.
   - The reveal shows what each partner selected, whether it was a Match, and plays audio feedback (happy chime or sad buzzer).
   - After a 5-second reveal, the next question starts.
   - At the end of the quiz, the final compatibility rating is calculated and presented along with a full itemized match breakdown!

## 🛠️ Features & Design Elements

- **Full Real-Time Sync**: Synchronized via Socket.io so both partners experience the countdown timer, selections, and reveal states at the exact same millisecond.
- **Glassmorphic Mobile Layout**: Optimized for mobile screens, offering a native app feeling with frosted-glass containers, neon gradients, and floating romantic heart animations.
- **Predefined Templates**: Easy setup with pre-written, highly engaging couple prompts.
- **Synthesized Web Audio**: Sound effects generated dynamically using the browser's AudioContext (tick-tocks, happy chords, mismatch buzzers, game over arpeggios).
