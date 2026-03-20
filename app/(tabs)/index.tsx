/**
 * TERRA POINTS — Jeu de territoire par points
 * React Native + react-native-svg
 *
 * Structure du fichier :
 *   1. Imports
 *   2. Constantes & thème de couleurs
 *   3. Logique de capture (cycle + polygone)
 *   4. Composants SVG (plateau, points, territoires)
 *   5. Composants UI (menu, score, header)
 *   6. Hook useGameState
 *   7. Composant principal
 *   8. Styles
 */

// ─────────────────────────────────────────────────────────────────────────────
// 1. IMPORTS
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView,
  StyleSheet, SafeAreaView, Pressable,
} from 'react-native';
import Svg, { Polygon, Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

// ─────────────────────────────────────────────────────────────────────────────
// 2. CONSTANTES & THÈME DE COULEURS
// ─────────────────────────────────────────────────────────────────────────────

const EMPTY     = 0;
const P1        = 1;
const P2        = 2;
const GRID_SIZE = 32;
const CELL      = 32;

const THEME = {
  bg:          '#0D1F0F',
  bgHeader:    '#122614',
  bgCell:      '#152918',
  bgScore:     '#1A3320',
  gridLine:    '#1F3D24',
  p1Primary:   '#34D399',
  p1Light:     'rgba(52, 211, 153, 0.22)',
  p1Border:    '#34D399',
  p2Primary:   '#FBBF24',
  p2Light:     'rgba(251, 191, 36, 0.22)',
  p2Border:    '#FBBF24',
  textPrimary: '#E2F5E8',
  textMuted:   '#6B9E78',
  accent:      '#4ADE80',
};

// ─────────────────────────────────────────────────────────────────────────────
// 3. LOGIQUE DE CAPTURE
// ─────────────────────────────────────────────────────────────────────────────

const findCycle = (grid, x, y, px, py, path, player) => {
  const idx = path.findIndex((p) => p.x === x && p.y === y);
  if (idx !== -1) return path.slice(idx);

  const directions = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  for (const [dx, dy] of directions) {
    const nx = x + dx, ny = y + dy;
    if (nx === px && ny === py) continue;
    if (grid[ny]?.[nx] === player) {
      const cycle = findCycle(grid, nx, ny, x, y, [...path, { x, y }], player);
      if (cycle) return cycle;
    }
  }
  return null;
};

const isInsidePolygon = (point, polygon) => {
  const { x, y } = point;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x, yi = polygon[i].y;
    const xj = polygon[j].x, yj = polygon[j].y;
    const intersects = (yi > y) !== (yj > y)
      && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
};

const detectCapture = (grid, startX, startY, player, alreadyCaptured) => {
  const enemy = player === P1 ? P2 : P1;
  const cycle = findCycle(grid, startX, startY, -1, -1, [], player);
  if (!cycle) return { newlyCapturedPoints: [] };

  const newlyCaptured = [];
  grid.forEach((row, y) =>
    row.forEach((cell, x) => {
      if (cell !== enemy) return;
      const key = `${x},${y}`;
      if (alreadyCaptured.has(key)) return;
      if (isInsidePolygon({ x, y }, cycle)) newlyCaptured.push(key);
    }),
  );

  return { cycle, newlyCapturedPoints: newlyCaptured };
};

// ─────────────────────────────────────────────────────────────────────────────
// 4. COMPOSANTS SVG
// ─────────────────────────────────────────────────────────────────────────────

/**
 * FIX PRINCIPAL — Deux bugs corrigés :
 *
 * BUG 1 : Les <Defs> avec RadialGradient étaient créés à l'intérieur de chaque
 *   GameDot individuel. react-native-svg ne supporte pas plusieurs blocs <Defs>
 *   imbriqués dans des composants enfants — seul le premier était pris en compte,
 *   les autres étaient ignorés et les points n'avaient pas de fill valide.
 *   → FIX : un seul bloc <Defs> au niveau du SVG racine avec deux dégradés
 *     partagés (gradP1 et gradP2), référencés par tous les points.
 *
 * BUG 2 : Le SVG était positionné en absoluteFill par-dessus la TapGrid,
 *   interceptant tous les événements tactiles avant qu'ils atteignent les
 *   Pressable — les clics ne déclenchaient rien.
 *   → FIX : le SVG est rendu en premier (position normale dans le flux),
 *     la TapGrid est posée en absoluteFill PAR-DESSUS avec pointerEvents actifs.
 */
const BoardSvg = ({ territories, grid }) => {
  const boardPx = GRID_SIZE * CELL;

  return (
    <Svg width={boardPx} height={boardPx}>

      {/* Un seul bloc Defs partagé par tous les points */}
      <Defs>
        <RadialGradient id="gradP1" cx="35%" cy="35%" r="65%">
          <Stop offset="0%"   stopColor="#FFFFFF" stopOpacity="0.7" />
          <Stop offset="45%"  stopColor="#34D399" stopOpacity="1"   />
          <Stop offset="100%" stopColor="#065F46" stopOpacity="1"   />
        </RadialGradient>
        <RadialGradient id="gradP2" cx="35%" cy="35%" r="65%">
          <Stop offset="0%"   stopColor="#FFFFFF" stopOpacity="0.7" />
          <Stop offset="45%"  stopColor="#FBBF24" stopOpacity="1"   />
          <Stop offset="100%" stopColor="#78350F" stopOpacity="1"   />
        </RadialGradient>
      </Defs>

      {/* Territoires capturés */}
      {territories.map((t, i) => (
        <Polygon
          key={i}
          points={t.points
            .map((p) => `${p.x * CELL + CELL / 2},${p.y * CELL + CELL / 2}`)
            .join(' ')}
          fill={t.owner === P1 ? THEME.p1Light : THEME.p2Light}
          stroke={t.owner === P1 ? THEME.p1Border : THEME.p2Border}
          strokeWidth={1.5}
          strokeLinejoin="round" />
      ))}

      {/* Points joués — utilisent les dégradés partagés */}
      {grid && grid.map((row, y) =>
        row.map((cell, x) => {
          if (cell === EMPTY) return null;
          const isP1 = cell === P1;
          const cx   = x * CELL + CELL / 2;
          const cy   = y * CELL + CELL / 2;
          return (
            <React.Fragment key={`${x},${y}`}>
              {/* Halo lumineux */}
              <Circle cx={cx} cy={cy} r={10}
                fill={isP1 ? THEME.p1Light : THEME.p2Light} />
              {/* Corps 3D avec dégradé */}
              <Circle cx={cx} cy={cy} r={7}
                fill={isP1 ? 'url(#gradP1)' : 'url(#gradP2)'} />
            </React.Fragment>
          );
        })
      )}
    </Svg>
  );
};

/**
 * Grille de Pressable invisibles posée EN ABSOLUTEFILL par-dessus le SVG.
 * Les lignes de la grille sont dessinées ici en tant que Views simples.
 */
const TapGrid = ({ grid, onPress }) => (
  <View style={StyleSheet.absoluteFill}>
    {grid && grid.map((row, y) => (
      <View key={y} style={S.row}>
        {row.map((cell, x) => (
          <Pressable key={x} onPress={() => onPress(x, y)} style={S.cell}>
            <View style={S.gridLineV} />
            <View style={S.gridLineH} />
          </Pressable>
        ))}
      </View>
    ))}
  </View>
);

// ─────────────────────────────────────────────────────────────────────────────
// 5. COMPOSANTS UI
// ─────────────────────────────────────────────────────────────────────────────

const MenuScreen = ({ onSelectMode }) => (
  <View style={S.menuContainer}>
    <Text style={S.menuIcon}>🌿</Text>
    <Text style={S.menuTitle}>TERRA POINTS</Text>
    <Text style={S.menuSubtitle}>Conquête de territoire</Text>

    <TouchableOpacity
      style={[S.menuBtn, { borderColor: THEME.p1Primary }]}
      onPress={() => onSelectMode(false)}>
      <Text style={S.menuBtnIcon}>👤</Text>
      <Text style={[S.menuBtnText, { color: THEME.p1Primary }]}>JOUEUR VS JOUEUR</Text>
    </TouchableOpacity>

    <TouchableOpacity
      style={[S.menuBtn, { borderColor: THEME.p2Primary }]}
      onPress={() => onSelectMode(true)}>
      <Text style={S.menuBtnIcon}>🤖</Text>
      <Text style={[S.menuBtnText, { color: THEME.p2Primary }]}>JOUEUR VS IA</Text>
    </TouchableOpacity>
  </View>
);

const ScorePill = ({ label, score, color, active }) => (
  <View style={[S.scorePill, active && { borderColor: color, borderWidth: 2 }]}>
    <View style={[S.scoreDot, { backgroundColor: color }]} />
    <Text style={S.pillLabel}>{label}</Text>
    <Text style={[S.pillScore, { color }]}>{score}</Text>
  </View>
);

const Header = ({ score, player, isAiMode, onQuit }) => (
  <View style={S.header}>
    <ScorePill label="P1" score={score.p1}
      color={THEME.p1Primary} active={player === P1} />
    <View style={S.headerCenter}>
      <Text style={S.turnText}>
        {player === P1 ? '🌿 Tour P1' : isAiMode ? '🤖 IA…' : '🍂 Tour P2'}
      </Text>
      <TouchableOpacity style={S.quitBtn} onPress={onQuit}>
        <Text style={S.quitText}>QUITTER</Text>
      </TouchableOpacity>
    </View>
    <ScorePill label={isAiMode ? 'IA' : 'P2'} score={score.p2}
      color={THEME.p2Primary} active={player === P2} />
  </View>
);

// ─────────────────────────────────────────────────────────────────────────────
// 6. HOOK useGameState
// ─────────────────────────────────────────────────────────────────────────────

const useGameState = () => {
  const [grid,        setGrid]        = useState(null);
  const [player,      setPlayer]      = useState(P1);
  const [isAiMode,    setIsAiMode]    = useState(null);
  const [territories, setTerritories] = useState([]);
  const [capturedSet, setCapturedSet] = useState(new Set());
  const [score,       setScore]       = useState({ p1: 0, p2: 0 });

  const initGame = useCallback((aiMode) => {
    setGrid(Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(EMPTY)));
    setIsAiMode(aiMode);
    setScore({ p1: 0, p2: 0 });
    setTerritories([]);
    setCapturedSet(new Set());
    setPlayer(P1);
  }, []);

  const playMove = useCallback((x, y, currentGrid, currentPlayer, currentCaptured) => {
    if (!currentGrid || currentGrid[y][x] !== EMPTY) return;

    const newGrid = currentGrid.map((r) => [...r]);
    newGrid[y][x] = currentPlayer;

    const { cycle, newlyCapturedPoints } = detectCapture(
      newGrid, x, y, currentPlayer, currentCaptured,
    );

    if (newlyCapturedPoints.length > 0) {
      setTerritories((prev) => [...prev, { points: cycle, owner: currentPlayer }]);
      const newCaptured = new Set(currentCaptured);
      newlyCapturedPoints.forEach((k) => newCaptured.add(k));
      setCapturedSet(newCaptured);
      setScore((s) => ({
        ...s,
        [currentPlayer === P1 ? 'p1' : 'p2']:
          s[currentPlayer === P1 ? 'p1' : 'p2'] + newlyCapturedPoints.length,
      }));
    }

    setGrid(newGrid);
    setPlayer(currentPlayer === P1 ? P2 : P1);
  }, []);

  // Tour de l'IA — coup aléatoire parmi les cases libres
  useEffect(() => {
    if (!isAiMode || player !== P2 || !grid) return;
    const available = [];
    grid.forEach((row, y) => row.forEach((cell, x) => {
      if (cell === EMPTY) available.push({ x, y });
    }));
    if (available.length === 0) return;

    const timer = setTimeout(() => {
      const move = available[Math.floor(Math.random() * available.length)];
      playMove(move.x, move.y, grid, P2, capturedSet);
    }, 600);
    return () => clearTimeout(timer);
  }, [player, isAiMode, grid, capturedSet, playMove]);

  const handlePress = useCallback((x, y) => {
    playMove(x, y, grid, player, capturedSet);
  }, [grid, player, capturedSet, playMove]);

  return {
    grid, player, isAiMode, territories, score,
    initGame, handlePress,
    quit: () => setIsAiMode(null),
  };
};

// ─────────────────────────────────────────────────────────────────────────────
// 7. COMPOSANT PRINCIPAL
// ─────────────────────────────────────────────────────────────────────────────

export default function TerraPoints() {
  const { grid, player, isAiMode, territories, score,
          initGame, handlePress, quit } = useGameState();

  if (isAiMode === null) {
    return <MenuScreen onSelectMode={initGame} />;
  }

  const boardPx = GRID_SIZE * CELL;

  return (
    <SafeAreaView style={S.container}>
      <Header score={score} player={player} isAiMode={isAiMode} onQuit={quit} />

      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <ScrollView showsVerticalScrollIndicator={false}>
          {/*
            SVG en premier dans le flux normal (dessine territoires + points).
            TapGrid en absoluteFill PAR-DESSUS pour capturer les touches.
            Les lignes de grille dans TapGrid sont visibles car les Pressable
            ont un fond transparent.
          */}
          <View style={{ width: boardPx, height: boardPx, backgroundColor: THEME.bgCell }}>
            <BoardSvg territories={territories} grid={grid} />
            <TapGrid grid={grid} onPress={handlePress} />
          </View>
        </ScrollView>
      </ScrollView>
    </SafeAreaView>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 8. STYLES
// ─────────────────────────────────────────────────────────────────────────────

const S = StyleSheet.create({
  container:     { flex: 1, backgroundColor: THEME.bg },

  menuContainer: { flex: 1, backgroundColor: THEME.bg, justifyContent: 'center', alignItems: 'center', padding: 24 },
  menuIcon:      { fontSize: 52, marginBottom: 8 },
  menuTitle:     { fontSize: 32, fontWeight: '900', color: THEME.accent, letterSpacing: 4, marginBottom: 4 },
  menuSubtitle:  { fontSize: 14, color: THEME.textMuted, marginBottom: 40, letterSpacing: 2 },
  menuBtn: {
    width: '80%', padding: 18, borderRadius: 16, borderWidth: 2,
    marginBottom: 18, alignItems: 'center', backgroundColor: THEME.bgScore,
    flexDirection: 'row', justifyContent: 'center', gap: 10,
  },
  menuBtnIcon: { fontSize: 20 },
  menuBtnText: { fontWeight: '800', fontSize: 15, letterSpacing: 1 },

  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 12, backgroundColor: THEME.bgHeader,
    borderBottomWidth: 1, borderBottomColor: THEME.gridLine,
  },
  headerCenter: { alignItems: 'center', gap: 6 },
  turnText:     { fontSize: 13, color: THEME.textPrimary, fontWeight: '700' },
  quitBtn:      { paddingHorizontal: 14, paddingVertical: 6, backgroundColor: '#1A2E1D', borderRadius: 8 },
  quitText:     { color: THEME.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 1 },

  scorePill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 12, paddingVertical: 8,
    backgroundColor: THEME.bgScore, borderRadius: 12,
    borderWidth: 2, borderColor: 'transparent', minWidth: 90,
  },
  scoreDot:  { width: 10, height: 10, borderRadius: 5 },
  pillLabel: { color: THEME.textMuted, fontSize: 11, fontWeight: '700' },
  pillScore: { fontSize: 20, fontWeight: '900', marginLeft: 2 },

  row:       { flexDirection: 'row' },
  cell:      { width: CELL, height: CELL, justifyContent: 'center', alignItems: 'center' },
  gridLineV: { position: 'absolute', width: 1, height: '100%', backgroundColor: THEME.gridLine },
  gridLineH: { position: 'absolute', width: '100%', height: 1, backgroundColor: THEME.gridLine },
});