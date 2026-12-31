# Canvas Tetris 🎮

A classic Tetris clone built with **HTML5 Canvas** and **vanilla JavaScript**. No frameworks, no build step.

## 🚀 Play Online

- **GitHub Pages:** [himanshukolla.github.io/canvas-tetris](https://himanshukolla.github.io/canvas-tetris/)
- **Vercel:** [canvas-tetris-wine.vercel.app](https://canvas-tetris-wine.vercel.app)

## ✨ Features

- Classic 10×20 board
- 7-bag randomizer, so every set of 7 pieces has one of each tetromino
- Score, lines and level tracking, with speed increasing every 10 lines
- Ghost piece showing where the current piece will land
- Next piece preview
- Hold a key to slide or soft drop continuously (DAS/ARR handling like modern Tetris)
- Wall and floor kicks, so pieces (including the I piece) can rotate against walls and the floor
- Pause and resume, with all input locked while paused or after Game Over
- Pauses automatically when you switch tabs or windows
- Sharp rendering on high-DPI screens, including 125% and 150% Windows scaling
- Mobile layout that scales the board to fit any phone screen without scrolling
- On-screen touch controls that repeat when held
- Console self-tests for core logic

## 🎮 Controls

**Keyboard**

| Key | Action |
|---|---|
| ← / → | Move (hold to slide) |
| ↓ | Soft drop (hold to keep dropping) |
| ↑ or `Z` | Rotate |
| `Space` | Hard drop (also starts or resumes the game) |
| `P` | Pause / resume |
| `R` | Restart |

**Touch (mobile):** on-screen buttons for move, rotate, soft drop and hard drop. Hold move or soft drop to repeat.

## 🧮 Scoring

| Action | Points |
|---|---|
| Single line | 100 × level |
| Double | 300 × level |
| Triple | 500 × level |
| Tetris (4 lines) | 800 × level |
| Hard drop | 2 per row dropped |

## 🛠 Run Locally

1. Clone the repo:

   ```bash
   git clone https://github.com/HimanshuKolla/canvas-tetris.git
   cd canvas-tetris
   ```

2. Open `index.html` in your browser. That's it, no install or build needed.

   Or, to serve it locally:

   ```bash
   npx serve .
   ```

## 📁 Project Structure

```
canvas-tetris/
├── index.html   # page layout
├── style.css    # styling
├── game.js      # game logic, rendering and input
└── README.md
```

## 🔧 How It Works

- The board is a 20×10 grid stored as a 2D array. Each cell is empty (`0`) or holds the letter of the piece that locked there.
- Pieces are square matrices. Rotation is a 90° matrix transform, with wall and floor kicks that nudge the piece sideways or up if the rotated shape would collide.
- A `requestAnimationFrame` loop applies gravity on a timer, handles held keys, and redraws the board every frame.
- Canvases are sized using `devicePixelRatio` so they stay crisp on any display, and the board is scaled to fit the window.

## 📄 License

[MIT](LICENSE)
