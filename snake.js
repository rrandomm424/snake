'use strict';

var GRID_WIDTH = 40;
var GRID_HEIGHT = 4;
var SNAKE_CELL = 1;
var FOOD_CELL = 2;
var TETRIS_BLOCK = 3;
var UP = {x: 0, y: -1};
var DOWN = {x: 0, y: 1};
var LEFT = {x: -1, y: 0};
var RIGHT = {x: 1, y: 0};
var INITIAL_SNAKE_LENGTH = 4;
var BRAILLE_SPACE = '\u2800';

var currentGame = 'snake'; // 'snake' or 'tetris'
var grid;
var snake;
var currentDirection;
var moveQueue;
var hasMoved;
var gamePaused = false;
var urlRevealed = false;
var whitespaceReplacementChar;

// Tetris variables
var tetrisBoard;
var currentPiece;
var tetrisScore;
var tetrisLinesCleared;
var tetrisLevel;
var tetrisGameOver;

// Tetris pieces (I, O, T, L, J, S, Z) - adapted for 4-row height, horizontal movement
var TETRIS_PIECES = [
  // I piece (4 cells)
  [[1, 1, 1, 1]],
  // O piece (2x2)
  [[1, 1],
   [1, 1]],
  // T piece
  [[1, 1, 1],
   [0, 1, 0]],
  // L piece
  [[1, 0],
   [1, 0],
   [1, 1]],
  // J piece
  [[0, 1],
   [0, 1],
   [1, 1]],
  // S piece
  [[0, 1, 1],
   [1, 1, 0]],
  // Z piece
  [[1, 1, 0],
   [0, 1, 1]]
];

function main() {
  detectBrowserUrlWhitespaceEscaping();
  cleanUrl();
  setupEventHandlers();
  drawMaxScore();
  initUrlRevealed();
  switchGame('snake');

  var lastFrameTime = Date.now();
  window.requestAnimationFrame(function frameHandler() {
    var now = Date.now();
    if (!gamePaused && now - lastFrameTime >= tickTime()) {
      updateWorld();
      drawWorld();
      lastFrameTime = now;
    }
    window.requestAnimationFrame(frameHandler);
  });
}

function detectBrowserUrlWhitespaceEscaping() {
  history.replaceState(null, null, '#' + BRAILLE_SPACE + BRAILLE_SPACE)
  if (location.hash.indexOf(BRAILLE_SPACE) == -1) {
    console.warn('Browser is escaping whitespace characters on URL')
    var replacementData = pickWhitespaceReplacementChar();
    whitespaceReplacementChar = replacementData[0];
    $('#url-escaping-note').classList.remove('invisible');
    $('#replacement-char-description').textContent = replacementData[1];
  }
}

function cleanUrl() {
  history.replaceState(null, null, location.pathname.replace(/\b\/$/, ''));
}

function setupEventHandlers() {
  var directionsByKey = {
    37: LEFT, 38: UP, 39: RIGHT, 40: DOWN,
    87: UP, 65: LEFT, 83: DOWN, 68: RIGHT,
    75: UP, 72: LEFT, 74: DOWN, 76: RIGHT
  };

  document.onkeydown = function (event) {
    var key = event.keyCode;
    if (key in directionsByKey) {
      if (currentGame === 'snake') {
        changeDirection(directionsByKey[key]);
      } else {
        moveTetrisPiece(directionsByKey[key]);
      }
    }
    if (key === 82) { // R key for rotate in tetris
      if (currentGame === 'tetris') {
        rotateTetrisPiece();
      }
    }
  };

  $('#up').ontouchstart = function () { 
    if (currentGame === 'snake') {
      changeDirection(UP);
    } else {
      moveTetrisPiece(UP);
    }
  };
  $('#down').ontouchstart = function () { 
    if (currentGame === 'snake') {
      changeDirection(DOWN);
    } else {
      moveTetrisPiece(DOWN);
    }
  };
  $('#left').ontouchstart = function () { 
    if (currentGame === 'snake') {
      changeDirection(LEFT);
    } else {
      moveTetrisPiece(LEFT);
    }
  };
  $('#right').ontouchstart = function () { 
    if (currentGame === 'snake') {
      changeDirection(RIGHT);
    } else {
      moveTetrisPiece(RIGHT);
    }
  };

  window.onblur = function pauseGame() {
    gamePaused = true;
    window.history.replaceState(null, null, location.hash + '[paused]');
  };

  window.onfocus = function unpauseGame() {
    gamePaused = false;
    drawWorld();
  };

  $('#reveal-url').onclick = function (e) {
    e.preventDefault();
    setUrlRevealed(!urlRevealed);
  };

  document.querySelectorAll('.expandable').forEach(function (expandable) {
    var expand = expandable.querySelector('.expand-btn');
    var collapse = expandable.querySelector('.collapse-btn');
    var content = expandable.querySelector('.expandable-content');
    expand.onclick = collapse.onclick = function () {
      expand.classList.remove('hidden');
      content.classList.remove('hidden');
      expandable.classList.toggle('expanded');
    };
    expandable.ontransitionend = function () {
      var expanded = expandable.classList.contains('expanded');
      expand.classList.toggle('hidden', expanded);
      content.classList.toggle('hidden', !expanded);
    };
  });

  // Game switch button
  $('#game-switch').onclick = function () {
    switchGame(currentGame === 'snake' ? 'tetris' : 'snake');
  };
}

function initUrlRevealed() {
  setUrlRevealed(Boolean(localStorage.urlRevealed));
}

function setUrlRevealed(value) {
  urlRevealed = value;
  $('#url-container').classList.toggle('invisible', !urlRevealed);
  if (urlRevealed) {
    localStorage.urlRevealed = 'y';
  } else {
    delete localStorage.urlRevealed;
  }
}

function switchGame(game) {
  currentGame = game;
  $('#game-switch').textContent = currentGame === 'snake' ? 'Play Tetris' : 'Play Snake';
  document.title = currentGame === 'snake' ? 'URL Snake!' : 'URL Tetris!';
  
  if (currentGame === 'snake') {
    startSnakeGame();
  } else {
    startTetrisGame();
  }
}

function startSnakeGame() {
  grid = new Array(GRID_WIDTH * 4);
  snake = [];
  for (var x = 0; x < INITIAL_SNAKE_LENGTH; x++) {
    var y = 2;
    snake.unshift({x: x, y: y});
    setCellAt(x, y, SNAKE_CELL);
  }
  currentDirection = RIGHT;
  moveQueue = [];
  hasMoved = false;
  dropFood();
}

function startTetrisGame() {
  tetrisBoard = new Array(GRID_WIDTH * GRID_HEIGHT);
  tetrisScore = 0;
  tetrisLinesCleared = 0;
  tetrisLevel = 1;
  tetrisGameOver = false;
  spawnTetrisPiece();
}

function spawnTetrisPiece() {
  var pieceIndex = Math.floor(Math.random() * TETRIS_PIECES.length);
  currentPiece = {
    shape: JSON.parse(JSON.stringify(TETRIS_PIECES[pieceIndex])),
    x: 0,
    y: Math.floor((GRID_HEIGHT - TETRIS_PIECES[pieceIndex].length) / 2)
  };
  
  if (isTetrisCollision()) {
    tetrisGameOver = true;
  }
}

function isTetrisCollision(offsetX, offsetY, shape) {
  offsetX = offsetX || 0;
  offsetY = offsetY || 0;
  shape = shape || currentPiece.shape;
  
  for (var y = 0; y < shape.length; y++) {
    for (var x = 0; x < shape[y].length; x++) {
      if (shape[y][x]) {
        var boardX = currentPiece.x + x + offsetX;
        var boardY = currentPiece.y + y + offsetY;
        
        if (boardX < 0 || boardX >= GRID_WIDTH || boardY < 0 || boardY >= GRID_HEIGHT) {
          return true;
        }
        
        if (tetrisBoard[boardY * GRID_WIDTH + boardX]) {
          return true;
        }
      }
    }
  }
  return false;
}

function moveTetrisPiece(direction) {
  if (tetrisGameOver) {
    startTetrisGame();
    return;
  }
  
  if (direction === LEFT) {
    if (!isTetrisCollision(-1, 0)) {
      currentPiece.x -= 1;
    }
  } else if (direction === RIGHT) {
    if (!isTetrisCollision(1, 0)) {
      currentPiece.x += 1;
    }
  } else if (direction === UP) {
    if (!isTetrisCollision(0, -1)) {
      currentPiece.y -= 1;
    }
  } else if (direction === DOWN) {
    if (!isTetrisCollision(0, 1)) {
      currentPiece.y += 1;
    }
  }
}

function rotateTetrisPiece() {
  if (tetrisGameOver) return;
  
  var shape = currentPiece.shape;
  var newShape = [];
  
  for (var x = 0; x < shape[0].length; x++) {
    newShape[x] = [];
    for (var y = shape.length - 1; y >= 0; y--) {
      newShape[x][shape.length - 1 - y] = shape[y][x];
    }
  }
  
  if (!isTetrisCollision(0, 0, newShape)) {
    currentPiece.shape = newShape;
  }
}

function lockTetrisPiece() {
  for (var y = 0; y < currentPiece.shape.length; y++) {
    for (var x = 0; x < currentPiece.shape[y].length; x++) {
      if (currentPiece.shape[y][x]) {
        var boardX = currentPiece.x + x;
        var boardY = currentPiece.y + y;
        tetrisBoard[boardY * GRID_WIDTH + boardX] = TETRIS_BLOCK;
      }
    }
  }
  
  clearTetrisLines();
  spawnTetrisPiece();
}

function clearTetrisLines() {
  var columnsCleared = 0;
  
  for (var x = GRID_WIDTH - 1; x >= 0; x--) {
    var columnFull = true;
    for (var y = 0; y < GRID_HEIGHT; y++) {
      if (!tetrisBoard[y * GRID_WIDTH + x]) {
        columnFull = false;
        break;
      }
    }
    
    if (columnFull) {
      columnsCleared++;
      
      for (var moveX = x; moveX > 0; moveX--) {
        for (var moveY = 0; moveY < GRID_HEIGHT; moveY++) {
          tetrisBoard[moveY * GRID_WIDTH + moveX] = tetrisBoard[moveY * GRID_WIDTH + (moveX - 1)];
        }
      }
      
      for (var moveY = 0; moveY < GRID_HEIGHT; moveY++) {
        tetrisBoard[moveY * GRID_WIDTH + 0] = 0;
      }
    }
  }
  
  if (columnsCleared > 0) {
    tetrisLinesCleared += columnsCleared;
    tetrisScore += columnsCleared;
  }
}

function updateWorld() {
  if (currentGame === 'snake') {
    updateSnake();
  } else {
    updateTetris();
  }
}

function updateSnake() {
  if (moveQueue.length) {
    currentDirection = moveQueue.pop();
  }

  var head = snake[0];
  var tail = snake[snake.length - 1];
  var newX = head.x + currentDirection.x;
  var newY = head.y + currentDirection.y;

  var outOfBounds = newX < 0 || newX >= GRID_WIDTH || newY < 0 || newY >= 4;
  var collidesWithSelf = cellAt(newX, newY) === SNAKE_CELL
    && !(newX === tail.x && newY === tail.y);

  if (outOfBounds || collidesWithSelf) {
    endSnakeGame();
    startSnakeGame();
    return;
  }

  var eatsFood = cellAt(newX, newY) === FOOD_CELL;
  if (!eatsFood) {
    snake.pop();
    setCellAt(tail.x, tail.y, null);
  }

  setCellAt(newX, newY, SNAKE_CELL);
  snake.unshift({x: newX, y: newY});

  if (eatsFood) {
    dropFood();
  }
}

function updateTetris() {
  if (tetrisGameOver) return;
  
  if (!isTetrisCollision(1, 0)) {
    currentPiece.x += 1;
  } else {
    lockTetrisPiece();
  }
}

function endSnakeGame() {
  var score = currentSnakeScore();
  var maxScore = parseInt(localStorage.maxScore || 0);
  if (score > 0 && score > maxScore && hasMoved) {
    localStorage.maxScore = score;
    localStorage.maxScoreGrid = gridString();
    drawMaxScore();
    showMaxScore();
  }
}

function drawWorld() {
  var hash;
  
  if (currentGame === 'snake') {
    hash = '#|' + snakeGridString() + '|[score:' + currentSnakeScore() + ']';
  } else {
    hash = '#|' + tetrisGridString() + '|[score:' + tetrisScore + ']';
  }

  if (urlRevealed) {
    $('#url').textContent = location.href.replace(/#.*$/, '') + hash;
  }

  if (whitespaceReplacementChar) {
    hash = hash.replace(/\u2800/g, whitespaceReplacementChar);
  }

  history.replaceState(null, null, hash);

  if (decodeURIComponent(location.hash) !== hash) {
    console.warn(
      'history.replaceState() throttling detected. Using location.hash fallback'
    );
    location.hash = hash;
  }
}

function snakeGridString() {
  var str = '';
  for (var x = 0; x < GRID_WIDTH; x += 2) {
    var n = 0
      | bitAt(x, 0) << 0
      | bitAt(x, 1) << 1
      | bitAt(x, 2) << 2
      | bitAt(x + 1, 0) << 3
      | bitAt(x + 1, 1) << 4
      | bitAt(x + 1, 2) << 5
      | bitAt(x, 3) << 6
      | bitAt(x + 1, 3) << 7;
    str += String.fromCharCode(0x2800 + n);
  }
  return str;
}

function tetrisGridString() {
  var str = '';
  for (var x = 0; x < GRID_WIDTH; x += 2) {
    var n = 0;
    
    for (var bitY = 0; bitY < 4; bitY++) {
      for (var bitX = 0; bitX < 2; bitX++) {
        var boardX = x + bitX;
        var boardY = bitY;
        var isSet = false;
        
        if (tetrisBoard[boardY * GRID_WIDTH + boardX]) {
          isSet = true;
        }
        
        if (currentPiece && !tetrisGameOver) {
          for (var py = 0; py < currentPiece.shape.length; py++) {
            for (var px = 0; px < currentPiece.shape[py].length; px++) {
              if (currentPiece.shape[py][px]) {
                var pieceX = currentPiece.x + px;
                var pieceY = currentPiece.y + py;
                if (pieceX === boardX && pieceY === boardY) {
                  isSet = true;
                }
              }
            }
          }
        }
        
        if (isSet) {
          if (bitX === 0) {
            if (bitY === 0) n |= 1 << 0;
            else if (bitY === 1) n |= 1 << 1;
            else if (bitY === 2) n |= 1 << 2;
            else if (bitY === 3) n |= 1 << 6;
          } else {
            if (bitY === 0) n |= 1 << 3;
            else if (bitY === 1) n |= 1 << 4;
            else if (bitY === 2) n |= 1 << 5;
            else if (bitY === 3) n |= 1 << 7;
          }
        }
      }
    }
    
    str += String.fromCharCode(0x2800 + n);
  }
  return str;
}

function gridString() {
  return snakeGridString();
}

function tickTime() {
  if (currentGame === 'snake') {
    var start = 125;
    var end = 75;
    return start + snake.length * (end - start) / grid.length;
  } else {
    return Math.max(100, 300 - tetrisLevel * 20);
  }
}

function currentSnakeScore() {
  return snake.length - INITIAL_SNAKE_LENGTH;
}

function currentScore() {
  if (currentGame === 'snake') {
    return currentSnakeScore();
  }
  return tetrisScore;
}

function cellAt(x, y) {
  return grid[x % GRID_WIDTH + y * GRID_WIDTH];
}

function bitAt(x, y) {
  return cellAt(x, y) ? 1 : 0;
}

function setCellAt(x, y, cellType) {
  grid[x % GRID_WIDTH + y * GRID_WIDTH] = cellType;
}

function dropFood() {
  var emptyCells = grid.length - snake.length;
  if (emptyCells === 0) {
    return;
  }
  var dropCounter = Math.floor(Math.random() * emptyCells);
  for (var i = 0; i < grid.length; i++) {
    if (grid[i] === SNAKE_CELL) {
      continue;
    }
    if (dropCounter === 0) {
      grid[i] = FOOD_CELL;
      break;
    }
    dropCounter--;
  }
}

function changeDirection(newDir) {
  var lastDir = moveQueue[0] || currentDirection;
  var opposite = newDir.x + lastDir.x === 0 && newDir.y + lastDir.y === 0;
  if (!opposite) {
    moveQueue.unshift(newDir);
  }
  hasMoved = true;
}

function drawMaxScore() {
  var maxScore = localStorage.maxScore;
  if (maxScore == null) {
    return;
  }

  var maxScorePoints = maxScore == 1 ? '1 point' : maxScore + ' points'
  var maxScoreGrid = localStorage.maxScoreGrid;

  $('#max-score-points').textContent = maxScorePoints;
  $('#max-score-grid').textContent = maxScoreGrid;
  $('#max-score-container').classList.remove('hidden');

  $('#share').onclick = function (e) {
    e.preventDefault();
    shareScore(maxScorePoints, maxScoreGrid);
  };
}

function showMaxScore() {
  if ($('#max-score-container.expanded')) return
  $('#max-score-container .expand-btn').click();
}

function shareScore(scorePoints, grid) {
  var message = '|' + grid + '| Got ' + scorePoints +
    ' playing this stupid game on the browser URL!';
  var url = $('link[rel=canonical]').href;
  if (navigator.share) {
    navigator.share({text: message, url: url});
  } else {
    navigator.clipboard.writeText(message + '\n' + url)
      .then(function () { showShareNote('copied to clipboard') })
      .catch(function () { showShareNote('clipboard write failed') })
  }
}

function showShareNote(message) {
  var note = $("#share-note");
  note.textContent = message;
  note.classList.remove("invisible");
  setTimeout(function () { note.classList.add("invisible") }, 1000);
}

function pickWhitespaceReplacementChar() {
  var candidates = [
    ['૟', 'strange symbols'],
    ['⟋', 'some weird slashes']
  ];

  var N = 5;
  var canvas = document.createElement('canvas');
  var ctx = canvas.getContext('2d');
  ctx.font = '30px system-ui';
  var targetWidth = ctx.measureText(BRAILLE_SPACE.repeat(N)).width;

  for (var i = 0; i < candidates.length; i++) {
    var char = candidates[i][0];
    var str = char.repeat(N);
    var width = ctx.measureText(str).width;
    var similarWidth = Math.abs(targetWidth - width) / targetWidth <= 0.1;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillText(str, 0, 30);
    var pixelData = ctx.getImageData(0, 0, width, 30).data;
    var totalPixels = pixelData.length / 4;
    var coloredPixels = 0;
    for (var j = 0; j < totalPixels; j++) {
      var alpha = pixelData[j * 4 + 3];
      if (alpha != 0) {
        coloredPixels++;
      }
    }
    var notTooDark = coloredPixels / totalPixels < 0.15;

    if (similarWidth && notTooDark) {
      return candidates[i];
    }
  }

  return ['░', 'some kind of "fog"'];
}

var $ = document.querySelector.bind(document);

main();
