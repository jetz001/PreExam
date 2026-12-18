import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import toast from 'react-hot-toast';
import {
    ArrowLeft,
    Bot,
    Calculator,
    Camera,
    Check,
    CheckCircle2,
    Crown,
    Delete,
    Download,
    HelpCircle,
    Layers,
    Play,
    Plus,
    RotateCcw,
    Sparkles,
    Timer,
    Trash2,
    Trophy,
    User,
    XCircle,
} from 'lucide-react';
import api from '../services/api';

export const SERIES_MAPS = [
    { id: 'series-10', label: 'โหมด 10 ข้อ (Speed)', desc: '10 ข้อ ไวปานสายฟ้า ชิงอันดับ 1', questionLimit: 10 },
    { id: 'series-20', label: 'โหมด 20 ข้อ (Standard)', desc: '20 ข้อ มาตรฐาน ก.พ. วัดความแม่นยำ', questionLimit: 20 },
    { id: 'series-30', label: 'โหมด 30 ข้อ (Marathon)', desc: '30 ข้อ มาราธอนอนุกรม ทดสอบความอึด', questionLimit: 30 },
];

const DEFAULT_BOTS = [
    { id: 'bot-1', name: 'MILO', is_bot: true, skill: 0.84, avgSec: 6.2 },
    { id: 'bot-2', name: 'LUNA', is_bot: true, skill: 0.76, avgSec: 7.5 },
    { id: 'bot-3', name: 'BRUNO', is_bot: true, skill: 0.68, avgSec: 8.8 },
];

// Safe arithmetic parser (+, -, *, /, parentheses) — no eval()
function evalSafeArithmetic(exprRaw) {
    const cleaned = String(exprRaw || '')
        .replace(/×/g, '*')
        .replace(/÷/g, '/')
        .replace(/,/g, '')
        .replace(/\s+/g, '');
    if (!cleaned || !/^[0-9+\-*/().]+$/.test(cleaned)) return null;

    let pos = 0;
    const peek = () => cleaned[pos];
    const consume = () => cleaned[pos++];

    function parseExpr() {
        let val = parseTerm();
        if (val === null) return null;
        while (peek() === '+' || peek() === '-') {
            const op = consume();
            const rhs = parseTerm();
            if (rhs === null) return null;
            val = op === '+' ? val + rhs : val - rhs;
        }
        return val;
    }

    function parseTerm() {
        let val = parseFactor();
        if (val === null) return null;
        while (peek() === '*' || peek() === '/') {
            const op = consume();
            const rhs = parseFactor();
            if (rhs === null) return null;
            if (op === '/') {
                if (rhs === 0) return null;
                val = val / rhs;
            } else {
                val = val * rhs;
            }
        }
        return val;
    }

    function parseFactor() {
        if (peek() === '+') {
            consume();
            return parseFactor();
        }
        if (peek() === '-') {
            consume();
            const f = parseFactor();
            return f === null ? null : -f;
        }
        if (peek() === '(') {
            consume();
            const val = parseExpr();
            if (peek() !== ')') return null;
            consume();
            return val;
        }
        const start = pos;
        let dotCount = 0;
        while (pos < cleaned.length && ((cleaned[pos] >= '0' && cleaned[pos] <= '9') || cleaned[pos] === '.')) {
            if (cleaned[pos] === '.') dotCount++;
            if (dotCount > 1) return null;
            pos++;
        }
        if (start === pos) return null;
        const num = Number(cleaned.slice(start, pos));
        return Number.isFinite(num) ? num : null;
    }

    const result = parseExpr();
    if (result === null || pos !== cleaned.length || !Number.isFinite(result)) return null;
    return Math.round(result * 10000) / 10000;
}

// Parse user input in a step box: supports "+2", "-3", "*2", "/2", "7+1", "7*2", "14"
function parseStepExpression(rawInput) {
    const raw = String(rawInput || '')
        .replace(/×/g, '*')
        .replace(/÷/g, '/')
        .replace(/,/g, '')
        .trim();
    if (!raw) return null;

    if (raw.startsWith('*') || raw.startsWith('/')) {
        const op = raw[0];
        const rhs = evalSafeArithmetic(raw.slice(1));
        if (rhs === null) return null;
        return { mode: op === '*' ? 'mul' : 'div', value: rhs, display: `${op}${rhs}` };
    }
    if (raw.startsWith('+')) {
        const rhs = evalSafeArithmetic(raw.slice(1));
        if (rhs === null) return null;
        return { mode: 'add', value: rhs, display: `+${rhs}` };
    }
    const val = evalSafeArithmetic(raw);
    if (val === null) return null;
    return { mode: 'expr', value: val, display: raw.startsWith('-') ? `${val}` : String(val) };
}

function applyStepToPrev(prevNum, parsedStep) {
    if (!parsedStep || !Number.isFinite(prevNum)) return null;
    if (parsedStep.mode === 'mul') return Math.round(prevNum * parsedStep.value * 10000) / 10000;
    if (parsedStep.mode === 'div') {
        if (parsedStep.value === 0) return null;
        return Math.round((prevNum / parsedStep.value) * 10000) / 10000;
    }
    return Math.round((prevNum + parsedStep.value) * 10000) / 10000;
}

function isStepValidForPair(prevNum, targetNum, parsedStep) {
    if (!parsedStep || !Number.isFinite(prevNum) || !Number.isFinite(targetNum)) return false;
    const applied = applyStepToPrev(prevNum, parsedStep);
    if (applied !== null && Math.abs(applied - targetNum) < 1e-4) return true;
    // Also accept if user typed a full formula that evaluates directly to targetNum (e.g. "3+2" = 5)
    if (parsedStep.mode === 'expr' && Math.abs(parsedStep.value - targetNum) < 1e-4) return true;
    return false;
}

function formatNumDisplay(n) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return '';
    const num = Number(n);
    return Number.isInteger(num) ? String(num) : String(Math.round(num * 100) / 100);
}

// Parse fraction step like "+5|+7" (stacked boxes) or "+5/+7"
function parseFractionStepExpression(rawInput) {
    const raw = String(rawInput || '')
        .replace(/×/g, '*')
        .replace(/÷/g, '/')
        .replace(/,/g, '')
        .trim();
    if (!raw) return null;

    const sepIdx = raw.includes('|') ? raw.indexOf('|') : raw.indexOf('/');
    if (sepIdx <= 0 || sepIdx >= raw.length - 1) return null;
    const numPart = raw.slice(0, sepIdx).trim();
    const denPart = raw.slice(sepIdx + 1).trim();

    const numStep = parseStepExpression(numPart);
    const denStep = parseStepExpression(denPart);
    if (!numStep || !denStep) return null;

    return {
        isFractionStep: true,
        numStep,
        denStep,
        display: `${numStep.display}|${denStep.display}`,
    };
}

function applyFractionStep(prevFrac, parsedFracStep) {
    if (!prevFrac || !parsedFracStep?.isFractionStep) return null;
    const nextNum = applyStepToPrev(prevFrac.num, parsedFracStep.numStep);
    const nextDen = applyStepToPrev(prevFrac.den, parsedFracStep.denStep);
    if (nextNum === null || nextDen === null || nextDen === 0) return null;
    return {
        num: nextNum,
        den: nextDen,
        display: `${formatNumDisplay(nextNum)}|${formatNumDisplay(nextDen)}`,
    };
}

function isFractionStepValidForPair(prevFrac, targetFrac, parsedFracStep) {
    if (!prevFrac || !targetFrac || !parsedFracStep?.isFractionStep) return false;
    return (
        isStepValidForPair(prevFrac.num, targetFrac.num, parsedFracStep.numStep) &&
        isStepValidForPair(prevFrac.den, targetFrac.den, parsedFracStep.denStep)
    );
}

function parseFractionValue(rawInput) {
    const cleaned = String(rawInput || '').trim().replace(/,/g, '');
    const m = cleaned.match(/^(-?\d+(?:\.\d+)?)\s*[|/]\s*(-?\d+(?:\.\d+)?)$/);
    if (!m) return null;
    const num = Number(m[1]);
    const den = Number(m[2]);
    if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return null;
    return {
        num,
        den,
        value: num / den,
        display: `${formatNumDisplay(num)}|${formatNumDisplay(den)}`,
    };
}

function splitFractionPair(val) {
    const str = String(val || '');
    const idx = str.indexOf('|');
    if (idx === -1) return [str, ''];
    return [str.slice(0, idx), str.slice(idx + 1)];
}

export default function NumberSeriesGame({
    mapId = 'series-10',
    roster = null,
    playerName = 'ผู้เล่น',
    gameId = 'number-series-arena',
    questionLimit: propQuestionLimit = null,
    onRaceFinish = null,
    onExit = null,
} = {}) {
    const initialMap = SERIES_MAPS.find((m) => m.id === mapId) || SERIES_MAPS[0];
    const [selectedLimit, setSelectedLimit] = useState(propQuestionLimit || initialMap.questionLimit);
    const [phase, setPhase] = useState(propQuestionLimit || roster ? 'loading' : 'setup'); // 'setup' | 'loading' | 'playing' | 'finished'
    const [questions, setQuestions] = useState([]);
    const [loadError, setLoadError] = useState('');
    const [qIndex, setQIndex] = useState(0);

    // Grid state for current question
    // row2[i] is between sequence[i] and sequence[i+1] (and last one is between sequence[last] and ?)
    const [row2Inputs, setRow2Inputs] = useState([]);
    const [row2Parsed, setRow2Parsed] = useState([]);
    const [row2Status, setRow2Status] = useState([]); // null | 'correct' | 'wrong'

    // Jump step for alternating / skipping series: 1 = adjacent, 2 = skip 1 (A/B), 3 = skip 2 (A/B/C)
    const [jumpStep, setJumpStep] = useState(1);

    // Extra scratch/difference rows (Row 3 and Row 4)
    const [visibleExtraRows, setVisibleExtraRows] = useState(0); // 0, 1 (Row 3), or 2 (Row 3 + Row 4)
    const [showCalcBar, setShowCalcBar] = useState(true);
    const [row3Inputs, setRow3Inputs] = useState([]);
    const [row3Status, setRow3Status] = useState([]);
    const [row4Inputs, setRow4Inputs] = useState([]);
    const [row4Status, setRow4Status] = useState([]);

    // Final '?' box
    const [answerInput, setAnswerInput] = useState('');
    const [answerStatus, setAnswerStatus] = useState(null); // null | 'correct' | 'wrong'

    // Focused cell for mobile calculator toolbar
    const [focusedCell, setFocusedCell] = useState(null); // { row: 1|2|3|4, idx: number }
    const inputRefs = useRef({});
    const puzzleCaptureRef = useRef(null);
    const podiumCaptureRef = useRef(null);
    const [capturing, setCapturing] = useState(false);

    const handleCaptureShareCard = async (targetRef, filename) => {
        if (!targetRef?.current || capturing) return;
        setCapturing(true);
        try {
            const dataUrl = await toPng(targetRef.current, {
                pixelRatio: 2,
                backgroundColor: '#0f0c29',
                filter: (node) => !node?.dataset?.noCapture,
            });
            // Download PNG
            const link = document.createElement('a');
            link.download = filename;
            link.href = dataUrl;
            link.click();

            // Also try copying image to clipboard for instant Ctrl+V paste into Facebook/LINE groups
            try {
                if (navigator.clipboard && window.ClipboardItem) {
                    const blob = await (await fetch(dataUrl)).blob();
                    await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
                    toast.success('แคปภาพ + คัดลอกลงคลิปบอร์ดแล้ว! กด Ctrl+V โพสลงกลุ่มได้เลย 📸');
                    return;
                }
            } catch {
                // clipboard write optional
            }
            toast.success('บันทึกรูปภาพพร้อมโพสลงกลุ่มแล้ว! 📸');
        } catch (err) {
            console.error('Capture failed:', err);
            toast.error('ไม่สามารถแคปภาพได้ กรุณาลองใหม่');
        } finally {
            setCapturing(false);
        }
    };

    // Scoring & stats
    const [playerScore, setPlayerScore] = useState(0);
    const [correctCount, setCorrectCount] = useState(0);
    const [elapsedSec, setElapsedSec] = useState(0);
    const [qStartTime, setQStartTime] = useState(Date.now());
    const [questionLocked, setQuestionLocked] = useState(false);
    const [feedbackBanner, setFeedbackBanner] = useState(null);
    const [celebrateBurst, setCelebrateBurst] = useState(null); // { score: number, answer: string } | null
    const [scoreSubmitted, setScoreSubmitted] = useState(false);

    // Competitors (Human + AI Bots or Room Roster)
    const [competitors, setCompetitors] = useState([]);

    const currentQ = questions[qIndex] || null;
    const totalQuestions = questions.length || selectedLimit;

    // Initialize competitors from roster or default bots
    const initCompetitors = (limit) => {
        const baseRoster = Array.isArray(roster) && roster.length > 0
            ? roster
            : [
                { id: 'human', name: playerName || 'คุณ', is_bot: false },
                ...DEFAULT_BOTS,
            ];
        return baseRoster.map((p, idx) => ({
            id: String(p.id || `p-${idx}`),
            name: String(p.name || `ผู้เล่น ${idx + 1}`),
            is_bot: Boolean(p.is_bot),
            score: 0,
            progress: 0,
            finished: false,
            skill: p.skill || (0.68 + ((idx * 7) % 20) / 100),
            avgSec: p.avgSec || (6 + (idx % 3) * 1.4),
            totalTarget: limit,
        }));
    };

    const startGameWithLimit = async (limit) => {
        setSelectedLimit(limit);
        setPhase('loading');
        setLoadError('');
        try {
            const res = await api.get(`/arcade/series-questions?limit=${limit}`);
            const list = Array.isArray(res?.data?.data) ? res.data.data : [];
            if (list.length === 0) {
                setLoadError('ไม่พบโจทย์อนุกรมในฐานข้อมูล D1');
                return;
            }
            setQuestions(list);
            setQIndex(0);
            setPlayerScore(0);
            setCorrectCount(0);
            setElapsedSec(0);
            setScoreSubmitted(false);
            setCompetitors(initCompetitors(list.length));
            resetBoardForQuestion(list[0]);
            setPhase('playing');
        } catch (err) {
            console.error('Failed to load series questions:', err);
            setLoadError('โหลดโจทย์อนุกรมไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
        }
    };

    const resetBoardForQuestion = (q) => {
        if (!q) return;
        const len = q.sequence.length;
        setRow2Inputs(Array(len).fill(''));
        setRow2Parsed(Array(len).fill(null));
        setRow2Status(Array(len).fill(null));
        setJumpStep(1);
        setVisibleExtraRows(0);
        setRow3Inputs(Array(Math.max(1, len - 1)).fill(''));
        setRow3Status(Array(Math.max(1, len - 1)).fill(null));
        setRow4Inputs(Array(Math.max(1, len - 2)).fill(''));
        setRow4Status(Array(Math.max(1, len - 2)).fill(null));
        setAnswerInput('');
        setAnswerStatus(null);
        setQuestionLocked(false);
        setFeedbackBanner(null);
        setCelebrateBurst(null);
        setQStartTime(Date.now());
        setFocusedCell({ row: 2, idx: 0 });
    };

    // Auto-start when launched from Lobby or with explicit propQuestionLimit
    useEffect(() => {
        if (phase === 'loading' && questions.length === 0 && !loadError) {
            startGameWithLimit(selectedLimit);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Game timer
    useEffect(() => {
        if (phase !== 'playing') return undefined;
        const timer = setInterval(() => setElapsedSec((s) => s + 1), 1000);
        return () => clearInterval(timer);
    }, [phase]);

    // AI Bot progression simulation
    useEffect(() => {
        if (phase !== 'playing') return undefined;
        const botTimer = setInterval(() => {
            setCompetitors((prev) =>
                prev.map((c) => {
                    if (!c.is_bot || c.finished) return c;
                    // Probability of advancing this 1.5s tick based on avgSec
                    const advanceProb = 1.5 / (c.avgSec || 7);
                    if (Math.random() > advanceProb) return c;

                    const nextProg = c.progress + 1;
                    const isHit = Math.random() < (c.skill || 0.75);
                    const gained = isHit ? 100 + Math.floor(Math.random() * 45) : 15;
                    const done = nextProg >= totalQuestions;
                    return {
                        ...c,
                        progress: Math.min(totalQuestions, nextProg),
                        score: c.score + gained,
                        finished: done,
                    };
                })
            );
        }, 1500);
        return () => clearInterval(botTimer);
    }, [phase, totalQuestions]);

    // Sync human competitor score & progress
    useEffect(() => {
        if (phase !== 'playing' && phase !== 'finished') return;
        setCompetitors((prev) =>
            prev.map((c) =>
                !c.is_bot && c.name === (playerName || 'คุณ') || c.id === 'human'
                    ? {
                        ...c,
                        score: playerScore,
                        progress: phase === 'finished' ? totalQuestions : qIndex,
                        finished: phase === 'finished',
                    }
                    : c
            )
        );
    }, [playerScore, qIndex, phase, totalQuestions, playerName]);

    // Submit score when finished
    useEffect(() => {
        if (phase !== 'finished' || scoreSubmitted) return;
        setScoreSubmitted(true);
        const submit = async () => {
            try {
                await api.post('/arcade/score', {
                    game_id: gameId,
                    score: playerScore,
                    metadata: {
                        mode: `${totalQuestions}-questions`,
                        correct: correctCount,
                        total: totalQuestions,
                        elapsed_sec: elapsedSec,
                    },
                });
            } catch {
                // ignore if guest
            }
            if (typeof onRaceFinish === 'function') {
                onRaceFinish({ score: playerScore, correct: correctCount, total: totalQuestions, elapsedSec });
            }
        };
        submit();
    }, [phase, scoreSubmitted, gameId, playerScore, totalQuestions, correctCount, elapsedSec, onRaceFinish]);

    const sortedLeaderboard = useMemo(() => {
        return [...competitors].sort((a, b) => b.score - a.score || b.progress - a.progress);
    }, [competitors]);

    const advanceToNextQuestion = (finalAnsStatus, greenStepsCount) => {
        if (questionLocked) return;
        setQuestionLocked(true);

        const secSpent = Math.max(1, (Date.now() - qStartTime) / 1000);
        const speedBonus = Math.max(0, Math.round(40 - secSpent * 2));
        const stepBonus = greenStepsCount * 15;
        const gained = finalAnsStatus === 'correct' ? 100 + speedBonus + stepBonus : stepBonus;

        setPlayerScore((s) => s + gained);
        if (finalAnsStatus === 'correct') {
            setCorrectCount((c) => c + 1);
            setCelebrateBurst({ score: gained, answer: currentQ.displayAnswer });
            setFeedbackBanner({
                type: 'correct',
                text: `ถูกต้อง! +${gained} คะแนน (${currentQ.displayAnswer})`,
            });
        } else {
            setCelebrateBurst(null);
            setFeedbackBanner({
                type: 'wrong',
                text: `คำตอบที่ถูกคือ ${currentQ.displayAnswer}${gained > 0 ? ` (+${gained} คะแนนความถี่)` : ''}`,
            });
        }

        const delayMs = finalAnsStatus === 'correct' ? 1450 : 1000;
        setTimeout(() => {
            setCelebrateBurst(null);
            const nextIdx = qIndex + 1;
            if (nextIdx >= questions.length) {
                setPhase('finished');
            } else {
                setQIndex(nextIdx);
                resetBoardForQuestion(questions[nextIdx]);
            }
        }, delayMs);
    };

    const handleChangeJumpStep = (nextJump) => {
        if (!currentQ || questionLocked || nextJump === jumpStep) return;
        const len = currentQ.sequence.length;
        setJumpStep(nextJump);
        setRow2Inputs(Array(len).fill(''));
        setRow2Parsed(Array(len).fill(null));
        setRow2Status(Array(len).fill(null));
        setFocusedCell({ row: 2, idx: 0 });
    };

    // Confirm/evaluate a specific cell (Row 2, 3, 4, or '?' answer)
    const confirmCell = (row, idx, overrideValue = null) => {
        if (!currentQ || questionLocked) return;

        if (row === 2) {
            const raw = overrideValue !== null ? overrideValue : row2Inputs[idx];
            const targetIdx = idx + jumpStep;
            if (targetIdx > currentQ.sequence.length) return; // beyond '?'
            const isTargetAnswer = targetIdx === currentQ.sequence.length;

            let parsed = null;
            let valid = false;
            let autoAns = null;

            if (currentQ.isFraction && currentQ.fractions) {
                parsed = parseFractionStepExpression(raw);
                if (!parsed) return;
                const prevFrac = currentQ.fractions[idx];
                const targetFrac = isTargetAnswer ? currentQ.answerFraction : currentQ.fractions[targetIdx];
                valid = isFractionStepValidForPair(prevFrac, targetFrac, parsed);
                if (isTargetAnswer && !answerInput.trim()) {
                    autoAns = applyFractionStep(prevFrac, parsed);
                }
            } else {
                parsed = parseStepExpression(raw);
                if (!parsed) return;
                const prevNum = currentQ.sequence[idx];
                const targetNum = isTargetAnswer ? currentQ.answer : currentQ.sequence[targetIdx];
                valid = isStepValidForPair(prevNum, targetNum, parsed);
                if (isTargetAnswer && !answerInput.trim()) {
                    const computedNum = applyStepToPrev(prevNum, parsed);
                    if (computedNum !== null) {
                        autoAns = {
                            value: computedNum,
                            display: formatNumDisplay(computedNum),
                        };
                    }
                }
            }

            const nextInputs = [...row2Inputs];
            nextInputs[idx] = parsed.display;
            const nextParsed = [...row2Parsed];
            nextParsed[idx] = parsed;
            const nextStatus = [...row2Status];
            nextStatus[idx] = valid ? 'correct' : 'wrong';

            setRow2Inputs(nextInputs);
            setRow2Parsed(nextParsed);
            setRow2Status(nextStatus);

            // If step pointing to '?' was just filled and '?' is empty, auto-compute '?'
            let nextAnsStatus = answerStatus;
            if (autoAns) {
                const isAnsCorrect = currentQ.isFraction && currentQ.answerFraction
                    ? Math.abs(autoAns.num - currentQ.answerFraction.num) < 1e-4 &&
                      Math.abs(autoAns.den - currentQ.answerFraction.den) < 1e-4
                    : Math.abs(autoAns.value - currentQ.answer) < 1e-4;
                nextAnsStatus = isAnsCorrect ? 'correct' : 'wrong';
                setAnswerInput(autoAns.display);
                setAnswerStatus(nextAnsStatus);
            }

            // Auto-advance if all active Row 2 boxes (where idx + jumpStep <= seq.length) AND '?' are filled
            const activeIndices = currentQ.sequence
                .map((_, i) => i)
                .filter((i) => i + jumpStep <= currentQ.sequence.length);
            const allRow2Done = activeIndices.every((i) => nextStatus[i] !== null);
            if (allRow2Done && nextAnsStatus !== null) {
                const greens = activeIndices.filter((i) => nextStatus[i] === 'correct').length;
                advanceToNextQuestion(nextAnsStatus, greens);
                return;
            }

            // Move focus to next active box in Row 2 or '?'
            const nextActive = activeIndices.find((i) => i > idx && nextStatus[i] === null);
            if (nextActive !== undefined) {
                const nextRef = inputRefs.current[`2-${nextActive}`];
                if (nextRef) nextRef.focus();
            } else {
                const ansRef = inputRefs.current['1-ans'];
                if (ansRef) ansRef.focus();
            }
            return;
        }

        if (row === 3 || row === 4) {
            const inputs = row === 3 ? row3Inputs : row4Inputs;
            const setInputs = row === 3 ? setRow3Inputs : setRow4Inputs;
            const statuses = row === 3 ? row3Status : row4Status;
            const setStatuses = row === 3 ? setRow3Status : setRow4Status;

            const raw = overrideValue !== null ? overrideValue : inputs[idx];
            const parsed = parseStepExpression(raw);
            if (!parsed) return;

            const nextInputs = [...inputs];
            nextInputs[idx] = parsed.display;
            setInputs(nextInputs);

            // Optional check against Row above if both adjacent cells above have numeric values
            const aboveValues = row === 3
                ? row2Parsed.map((p) => (p ? p.value : null))
                : row3Inputs.map((v) => {
                    const p = parseStepExpression(v);
                    return p ? p.value : null;
                });
            const leftVal = aboveValues[idx];
            const rightVal = aboveValues[idx + 1];
            const nextStatuses = [...statuses];
            if (leftVal !== null && rightVal !== null) {
                nextStatuses[idx] = isStepValidForPair(leftVal, rightVal, parsed) ? 'correct' : 'wrong';
            } else {
                nextStatuses[idx] = 'evaluated';
            }
            setStatuses(nextStatuses);

            if (idx + 1 < inputs.length) {
                const nextRef = inputRefs.current[`${row}-${idx + 1}`];
                if (nextRef) nextRef.focus();
            }
            return;
        }

        if (row === 1) {
            const raw = overrideValue !== null ? overrideValue : answerInput;
            let isCorrect = false;
            let formatted = '';

            if (currentQ.isFraction && currentQ.answerFraction) {
                const frac = parseFractionValue(raw);
                if (!frac) return;
                formatted = frac.display;
                isCorrect =
                    (Math.abs(frac.num - currentQ.answerFraction.num) < 1e-4 &&
                        Math.abs(frac.den - currentQ.answerFraction.den) < 1e-4) ||
                    Math.abs(frac.value - currentQ.answer) < 1e-4;
            } else {
                const val = evalSafeArithmetic(raw);
                if (val === null) return;
                formatted = formatNumDisplay(val);
                isCorrect = Math.abs(val - currentQ.answer) < 1e-4;
            }

            setAnswerInput(formatted);
            setAnswerStatus(isCorrect ? 'correct' : 'wrong');

            const greens = row2Status.filter((s) => s === 'correct').length;
            advanceToNextQuestion(isCorrect ? 'correct' : 'wrong', greens);
        }
    };

    const handleChoicePick = (choiceStr) => {
        if (!currentQ || questionLocked) return;
        confirmCell(1, 0, choiceStr);
    };

    // Mobile calculator quick-key insertion
    const handleQuickCalcKey = (token) => {
        if (!focusedCell || questionLocked) return;
        const { row, idx, part } = focusedCell;

        const updateVal = (current, setter) => {
            if (token === 'BACK') {
                setter(current.slice(0, -1));
            } else if (token === 'OK') {
                confirmCell(row, idx);
            } else {
                setter(current + token);
            }
        };

        if (row === 2 && currentQ?.isFraction) {
            const [topVal, botVal] = splitFractionPair(row2Inputs[idx] || '');
            const targetPart = part === 'den' ? 'den' : 'num';
            updateVal(targetPart === 'num' ? topVal : botVal, (v) => {
                const next = [...row2Inputs];
                next[idx] = targetPart === 'num' ? `${v}|${botVal}` : `${topVal}|${v}`;
                setRow2Inputs(next);
            });
        } else if (row === 2) {
            updateVal(row2Inputs[idx] || '', (v) => {
                const next = [...row2Inputs];
                next[idx] = v;
                setRow2Inputs(next);
            });
        } else if (row === 3) {
            updateVal(row3Inputs[idx] || '', (v) => {
                const next = [...row3Inputs];
                next[idx] = v;
                setRow3Inputs(next);
            });
        } else if (row === 4) {
            updateVal(row4Inputs[idx] || '', (v) => {
                const next = [...row4Inputs];
                next[idx] = v;
                setRow4Inputs(next);
            });
        } else if (row === 1 && currentQ?.isFraction) {
            const [topVal, botVal] = splitFractionPair(answerInput || '');
            const targetPart = part === 'den' ? 'den' : 'num';
            updateVal(targetPart === 'num' ? topVal : botVal, (v) => {
                setAnswerInput(targetPart === 'num' ? `${v}|${botVal}` : `${topVal}|${v}`);
            });
        } else if (row === 1) {
            updateVal(answerInput || '', setAnswerInput);
        }
    };

    const handleKeyDownCell = (e, row, idx) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            confirmCell(row, idx);
        }
    };

    // ─── SETUP SCREEN (Standalone mode) ───
    if (phase === 'setup') {
        return (
            <div className="min-h-screen bg-gradient-to-br from-[#0f0c29] via-[#1e1b4b] to-[#0b132b] text-white flex items-center justify-center p-4">
                <div className="max-w-2xl w-full rounded-3xl border border-white/15 bg-white/10 backdrop-blur-xl p-6 sm:p-8 shadow-2xl space-y-6">
                    <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center text-slate-950 shadow-lg">
                                <Calculator size={26} strokeWidth={2.5} />
                            </div>
                            <div>
                                <h1 className="text-2xl sm:text-3xl font-black">อนุกรม (Number Series Arena)</h1>
                                <p className="text-xs sm:text-sm text-white/75">
                                    ฝึกคิดความถี่อนุกรม ก.พ. จากคลัง D1 พร้อมเครื่องคิดเลขในตัว &amp; แข่งกับบอท
                                </p>
                            </div>
                        </div>
                        {onExit && (
                            <button
                                type="button"
                                onClick={onExit}
                                className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-bold hover:bg-white/20 cursor-pointer"
                            >
                                กลับ
                            </button>
                        )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {SERIES_MAPS.map((m) => (
                            <button
                                key={m.id}
                                type="button"
                                onClick={() => startGameWithLimit(m.questionLimit)}
                                className="text-left rounded-2xl border border-white/20 bg-white/10 hover:bg-emerald-500/20 hover:border-emerald-400/60 p-4 transition-all cursor-pointer group"
                            >
                                <div className="text-lg font-black text-amber-300 group-hover:text-emerald-300">
                                    {m.questionLimit} ข้อ
                                </div>
                                <div className="text-sm font-bold text-white mt-1">{m.label}</div>
                                <div className="text-xs text-white/70 mt-1">{m.desc}</div>
                            </button>
                        ))}
                    </div>
                </div>
            </div>
        );
    }

    // ─── LOADING / ERROR SCREEN ───
    if (phase === 'loading') {
        return (
            <div className="min-h-screen bg-[#0f0c29] text-white flex flex-col items-center justify-center p-6 gap-4">
                {loadError ? (
                    <div className="max-w-md text-center space-y-4 rounded-3xl border border-rose-400/30 bg-rose-500/10 p-6">
                        <XCircle className="w-12 h-12 text-rose-400 mx-auto" />
                        <div className="font-bold text-lg">{loadError}</div>
                        <div className="flex items-center justify-center gap-3">
                            <button
                                type="button"
                                onClick={() => startGameWithLimit(selectedLimit)}
                                className="rounded-xl bg-amber-400 text-slate-950 px-4 py-2 text-sm font-black cursor-pointer"
                            >
                                ลองใหม่
                            </button>
                            {onExit && (
                                <button
                                    type="button"
                                    onClick={onExit}
                                    className="rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-bold cursor-pointer"
                                >
                                    ออก
                                </button>
                            )}
                        </div>
                    </div>
                ) : (
                    <>
                        <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center animate-bounce">
                            <Calculator className="w-7 h-7 text-emerald-300" />
                        </div>
                        <div className="font-black text-lg">กำลังสุ่มโจทย์อนุกรม {selectedLimit} ข้อจาก D1...</div>
                    </>
                )}
            </div>
        );
    }

    // ─── FINISHED PODIUM SCREEN ───
    if (phase === 'finished') {
        const winner = sortedLeaderboard[0];
        const humanRank = sortedLeaderboard.findIndex((p) => !p.is_bot) + 1;
        return (
            <div className="min-h-screen bg-gradient-to-br from-[#0f0c29] via-[#1e1b4b] to-[#0b132b] text-white flex items-center justify-center p-4 overflow-y-auto">
                <div
                    ref={podiumCaptureRef}
                    className="max-w-2xl w-full rounded-3xl border border-white/20 bg-gradient-to-b from-[#1e1b4b]/95 to-[#0f172a]/95 backdrop-blur-xl p-6 sm:p-8 shadow-2xl space-y-6"
                >
                    <div className="flex items-center justify-between border-b border-white/10 pb-3">
                        <div className="flex items-center gap-2">
                            <span className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-emerald-400 to-teal-500 text-slate-950 font-black text-xs">
                                PreExam!
                            </span>
                            <span className="text-xs font-extrabold text-white/80">อนุกรม ก.พ. • โหมด {totalQuestions} ข้อ</span>
                        </div>
                        <span className="text-[11px] font-bold text-amber-300">preexam.online</span>
                    </div>

                    <div className="text-center space-y-2">
                        <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-300 to-orange-500 flex items-center justify-center text-slate-950 shadow-xl">
                            <Trophy size={34} />
                        </div>
                        <h2 className="text-2xl sm:text-3xl font-black">
                            {humanRank === 1 ? '🏆 คุณชนะอันดับ 1!' : `จบเกม! คุณได้อันดับที่ ${humanRank}`}
                        </h2>
                        <p className="text-sm text-white/80">
                            ผู้ชนะ: <strong className="text-amber-300">{winner?.name}</strong> • ตอบถูก {correctCount}/{totalQuestions} ข้อ • ใช้เวลา {elapsedSec} วิ
                        </p>
                    </div>

                    <div className="space-y-2">
                        {sortedLeaderboard.map((p, idx) => (
                            <div
                                key={p.id}
                                className={`flex items-center justify-between rounded-2xl px-4 py-3 border ${
                                    idx === 0
                                        ? 'bg-amber-400/20 border-amber-300/60'
                                        : !p.is_bot
                                            ? 'bg-emerald-500/20 border-emerald-400/50'
                                            : 'bg-white/5 border-white/10'
                                }`}
                            >
                                <div className="flex items-center gap-3">
                                    <span className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center font-black text-sm">
                                        {idx === 0 ? <Crown size={15} className="text-amber-300" /> : idx + 1}
                                    </span>
                                    <div className="flex items-center gap-2 font-bold">
                                        {p.is_bot ? <Bot size={16} className="text-sky-300" /> : <User size={16} className="text-emerald-300" />}
                                        <span>{p.name}</span>
                                        {!p.is_bot && (
                                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 font-black">
                                                YOU
                                            </span>
                                        )}
                                    </div>
                                </div>
                                <div className="font-black text-amber-300 text-base sm:text-lg">
                                    {p.score.toLocaleString()} คะแนน
                                </div>
                            </div>
                        ))}
                    </div>

                    <div data-no-capture="true" className="flex flex-wrap items-center justify-center gap-3">
                        <button
                            type="button"
                            disabled={capturing}
                            onClick={() => handleCaptureShareCard(podiumCaptureRef, `preexam-series-rank-${humanRank}.png`)}
                            className="inline-flex items-center gap-2 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 px-5 py-3 text-sm font-black shadow-lg cursor-pointer disabled:opacity-60"
                        >
                            <Camera size={16} />
                            <span>{capturing ? 'กำลังแคป...' : 'แคปผลคะแนนลงกลุ่ม'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => startGameWithLimit(selectedLimit)}
                            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-500 text-slate-950 px-5 py-3 text-sm font-black shadow-lg hover:brightness-105 cursor-pointer"
                        >
                            <RotateCcw size={16} />
                            <span>เล่นอีกครั้ง ({selectedLimit} ข้อ)</span>
                        </button>
                        {onExit && (
                            <button
                                type="button"
                                onClick={onExit}
                                className="inline-flex items-center gap-2 rounded-2xl border border-white/25 bg-white/10 text-white px-5 py-3 text-sm font-bold hover:bg-white/20 cursor-pointer"
                            >
                                <ArrowLeft size={16} />
                                <span>กลับล็อบบี้</span>
                            </button>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    // ─── ACTIVE GAMEPLAY ───
    const seq = currentQ?.sequence || [];

    return (
        <div className="min-h-screen w-full bg-gradient-to-br from-[#0f0c29] via-[#1e1b4b] to-[#0b132b] text-white flex flex-col overflow-y-auto">
            {/* Top HUD */}
            <header className="sticky top-0 z-20 border-b border-white/15 bg-slate-950/75 backdrop-blur-md px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                    {onExit && (
                        <button
                            type="button"
                            onClick={onExit}
                            className="rounded-xl border border-white/20 bg-white/10 p-2 hover:bg-white/20 cursor-pointer"
                            title="ออกจากเกม"
                        >
                            <ArrowLeft size={18} />
                        </button>
                    )}
                    <div>
                        <div className="text-sm sm:text-base font-black flex items-center gap-2">
                            <Calculator size={17} className="text-emerald-300" />
                            <span>อนุกรม ({totalQuestions} ข้อ)</span>
                        </div>
                        <div className="text-xs text-white/75">
                            ข้อที่ <strong className="text-amber-300">{qIndex + 1}</strong> / {totalQuestions}
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-2 sm:gap-3 text-xs sm:text-sm font-bold">
                    <button
                        type="button"
                        disabled={capturing}
                        onClick={() => handleCaptureShareCard(puzzleCaptureRef, `preexam-series-q${qIndex + 1}.png`)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:brightness-105 text-slate-950 px-3 py-1.5 text-xs font-black shadow cursor-pointer disabled:opacity-60"
                        title="แคปภาพโจทย์ข้อนี้พร้อมวิธีคิดเพื่อโพสลงกลุ่ม"
                    >
                        <Camera size={14} />
                        <span className="hidden sm:inline">{capturing ? 'กำลังแคป...' : 'แคปโพสลงกลุ่ม'}</span>
                        <span className="sm:hidden">แคป</span>
                    </button>
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 border border-white/15 px-3 py-1.5">
                        <Timer size={14} className="text-sky-300" />
                        <span>{elapsedSec}s</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400/20 border border-amber-300/40 px-3 py-1.5 text-amber-200 font-black">
                        <Trophy size={14} className="text-amber-300" />
                        <span>{playerScore.toLocaleString()}</span>
                    </span>
                </div>
            </header>

            {/* Main Content + Live Scoreboard */}
            <div className="flex-1 max-w-6xl w-full mx-auto p-3 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left / Center: Puzzle Board */}
                <div className="lg:col-span-8 space-y-4">
                    {/* Feedback Toast Banner */}
                    {feedbackBanner && (
                        <div
                            className={`rounded-2xl px-4 py-3 text-sm font-black flex items-center gap-2 border ${
                                feedbackBanner.type === 'correct'
                                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                                    : 'bg-rose-500/25 border-rose-400 text-rose-100'
                            }`}
                        >
                            {feedbackBanner.type === 'correct' ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                            <span>{feedbackBanner.text}</span>
                        </div>
                    )}

                    {/* Multi-row Sequence Calculator Card (Screenshot-Ready Share Card) */}
                    <div
                        ref={puzzleCaptureRef}
                        className="relative rounded-3xl border border-white/25 bg-gradient-to-b from-[#1e1b4b]/95 via-[#171a3f]/95 to-[#0f172a]/95 backdrop-blur-xl p-4 sm:p-6 shadow-[0_24px_60px_rgba(0,0,0,0.55)] space-y-5 overflow-hidden"
                    >
                        {/* Branded Studio Header Strip for Clean Screenshots */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                            <div className="flex items-center gap-2">
                                <span className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-emerald-400 to-teal-500 text-slate-950 font-black text-xs shadow">
                                    PreExam!
                                </span>
                                <span className="text-xs sm:text-sm font-black text-white">
                                    โจทย์อนุกรม ก.พ. • ข้อที่ {qIndex + 1}/{totalQuestions}
                                </span>
                                {currentQ?.isFraction && (
                                    <span className="px-2 py-0.5 rounded-full bg-sky-500/25 border border-sky-400/40 text-sky-200 text-[10px] font-black">
                                        เศษส่วน
                                    </span>
                                )}
                                {jumpStep > 1 && (
                                    <span className="px-2 py-0.5 rounded-full bg-amber-400/25 border border-amber-300/40 text-amber-200 text-[10px] font-black">
                                        สลับ {jumpStep} ชุด
                                    </span>
                                )}
                            </div>
                            <span className="text-[11px] font-extrabold text-amber-300/90">
                                preexam.online
                            </span>
                        </div>
                        {/* Correct Answer Celebration Overlay */}
                        {celebrateBurst && (
                            <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
                                <style>{`
                                    @keyframes nsPopIn {
                                        0% { opacity: 0; transform: scale(0.55) translateY(16px); }
                                        45% { opacity: 1; transform: scale(1.1) translateY(-6px); }
                                        100% { opacity: 1; transform: scale(1) translateY(-10px); }
                                    }
                                    @keyframes nsBurst {
                                        0% { opacity: 1; transform: translate(0, 0) scale(0.5) rotate(0deg); }
                                        100% { opacity: 0; transform: translate(var(--tx), var(--ty)) scale(1.25) rotate(var(--rot)); }
                                    }
                                `}</style>
                                <div className="absolute inset-0 bg-emerald-500/15 animate-pulse" />
                                {[
                                    { tx: '-110px', ty: '-75px', rot: '-25deg', col: '#34d399' },
                                    { tx: '115px', ty: '-70px', rot: '30deg', col: '#fbbf24' },
                                    { tx: '-130px', ty: '25px', rot: '-40deg', col: '#38bdf8' },
                                    { tx: '130px', ty: '30px', rot: '45deg', col: '#f472b6' },
                                    { tx: '-60px', ty: '-105px', rot: '15deg', col: '#fde047' },
                                    { tx: '65px', ty: '-100px', rot: '-18deg', col: '#a7f3d0' },
                                    { tx: '-85px', ty: '75px', rot: '35deg', col: '#fde047' },
                                    { tx: '85px', ty: '75px', rot: '-35deg', col: '#34d399' },
                                ].map((p, pi) => (
                                    <span
                                        key={pi}
                                        style={{
                                            '--tx': p.tx,
                                            '--ty': p.ty,
                                            '--rot': p.rot,
                                            backgroundColor: p.col,
                                            animation: 'nsBurst 1.1s cubic-bezier(0.16, 1, 0.3, 1) forwards',
                                        }}
                                        className="absolute w-3.5 h-3.5 rounded-sm shadow-lg"
                                    />
                                ))}
                                <div
                                    style={{ animation: 'nsPopIn 0.45s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}
                                    className="relative flex flex-col items-center gap-1 rounded-3xl border-2 border-emerald-300 bg-slate-950/90 px-7 py-4 shadow-[0_0_40px_rgba(16,185,129,0.65)]"
                                >
                                    <div className="flex items-center gap-2 text-emerald-300 font-black text-xl sm:text-2xl">
                                        <CheckCircle2 size={26} />
                                        <span>ถูกต้อง! {celebrateBurst.answer}</span>
                                    </div>
                                    <div className="text-amber-300 font-black text-base sm:text-lg">
                                        +{celebrateBurst.score} คะแนน ✨
                                    </div>
                                </div>
                            </div>
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-white/80 flex items-center gap-1.5">
                                <Sparkles size={14} className="text-amber-300" />
                                <span>
                                    {currentQ?.isFraction
                                        ? 'อนุกรมเศษส่วน: ใส่ความถี่ตัวเศษด้านบน และตัวส่วนด้านล่าง แล้วกด Enter หรือ ✓'
                                        : 'ใส่ความถี่ในแถวที่ 2 (+, -, *, / ได้เหมือนเครื่องคิดเลข) แล้วกด Enter หรือ ✓'}
                                </span>
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                                {/* Skip / Alternating Series Selector */}
                                <div className="inline-flex rounded-xl bg-slate-950/50 border border-white/15 p-0.5">
                                    {[
                                        { j: 1, label: 'ติดกัน' },
                                        { j: 2, label: 'ข้าม 1 ช่อง' },
                                        { j: 3, label: 'ข้าม 2 ช่อง' },
                                    ].map((opt) => (
                                        <button
                                            key={opt.j}
                                            type="button"
                                            disabled={questionLocked}
                                            onClick={() => handleChangeJumpStep(opt.j)}
                                            className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer ${
                                                jumpStep === opt.j
                                                    ? 'bg-amber-400 text-slate-950 shadow'
                                                    : 'text-white/75 hover:text-white'
                                            }`}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                                {visibleExtraRows < 2 && (
                                    <button
                                        type="button"
                                        onClick={() => setVisibleExtraRows((r) => Math.min(2, r + 1))}
                                        className="inline-flex items-center gap-1 rounded-xl bg-sky-500/20 border border-sky-400/40 px-2.5 py-1 text-xs font-bold text-sky-200 hover:bg-sky-500/30 cursor-pointer"
                                    >
                                        <Plus size={13} />
                                        <span>เพิ่มแถวที่ {visibleExtraRows + 3}</span>
                                    </button>
                                )}
                                {visibleExtraRows > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setVisibleExtraRows((r) => Math.max(0, r - 1))}
                                        className="inline-flex items-center gap-1 rounded-xl bg-white/10 border border-white/20 px-2.5 py-1 text-xs font-bold text-white/80 hover:bg-white/20 cursor-pointer"
                                        title="ซ่อนแถวล่าง"
                                    >
                                        <Trash2 size={12} />
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Horizontal Scrollable Pyramid Grid with Centered Skip-Step Connectors */}
                        {(() => {
                            const boxW = seq.length >= 7 ? 58 : 66;
                            const gap = seq.length >= 7 ? 8 : 10;
                            const colPitch = boxW + gap;
                            const ansBoxW = seq.length >= 7 ? 68 : 78;
                            const totalGridW = seq.length * colPitch + ansBoxW;
                            const stepBoxW = 72;
                            const laneCount = jumpStep;
                            const laneH = currentQ?.isFraction ? 70 : (jumpStep === 1 ? 46 : 54);
                            const connectorsAreaH = 20 + laneCount * laneH;
                            const getBoxCenterX = (i) =>
                                i >= seq.length
                                    ? seq.length * colPitch + ansBoxW / 2
                                    : i * colPitch + boxW / 2;
                            const groupColors = ['#38bdf8', '#fbbf24', '#e879f9'];
                            const groupBadgeColors = ['bg-sky-400 text-slate-950', 'bg-amber-400 text-slate-950', 'bg-fuchsia-400 text-slate-950'];
                            const groupNames = ['ชุด A', 'ชุด B', 'ชุด C'];

                            return (
                        <div className="overflow-x-auto pb-2">
                            <style>{`
                                @keyframes nsDashFlow {
                                    to { stroke-dashoffset: -22; }
                                }
                            `}</style>
                            <div style={{ width: `${totalGridW}px` }} className="mx-auto space-y-0">
                                {/* ROW 1: Question Sequence + '?' Box */}
                                <div className="flex items-center pt-2" style={{ gap: `${gap}px` }}>
                                    {seq.map((num, idx) => {
                                        const incomingStatus = idx >= jumpStep ? row2Status[idx - jumpStep] : null;
                                        const boxBorder =
                                            incomingStatus === 'correct'
                                                ? 'border-emerald-400 bg-emerald-500/25 shadow-[0_0_16px_rgba(16,185,129,0.45)]'
                                                : incomingStatus === 'wrong'
                                                    ? 'border-rose-400 bg-rose-500/25 shadow-[0_0_16px_rgba(244,63,94,0.45)]'
                                                    : 'border-white/30 bg-white/15';

                                        const groupIdx = idx % jumpStep;
                                        const frac = currentQ?.isFraction ? currentQ?.fractions?.[idx] : null;

                                        return (
                                            <div
                                                key={idx}
                                                style={{ width: `${boxW}px` }}
                                                className={`relative shrink-0 h-14 sm:h-16 rounded-2xl border-2 flex items-center justify-center font-black text-base sm:text-xl transition-all ${boxBorder}`}
                                            >
                                                {jumpStep > 1 && (
                                                    <span
                                                        className={`absolute -top-2.5 left-1/2 -translate-x-1/2 px-1.5 py-0.2 rounded-full text-[9px] font-black shadow whitespace-nowrap ${groupBadgeColors[groupIdx]}`}
                                                    >
                                                        {groupNames[groupIdx]}
                                                    </span>
                                                )}
                                                {frac ? (
                                                    <div className="flex flex-col items-center leading-none text-xs sm:text-sm">
                                                        <span>{frac.num}</span>
                                                        <span className="w-7 h-[2px] bg-white/80 my-0.5" />
                                                        <span>{frac.den}</span>
                                                    </div>
                                                ) : (
                                                    currentQ.displaySequence[idx]
                                                )}
                                            </div>
                                        );
                                    })}

                                    {/* Final '?' Answer Input Box */}
                                    <div
                                        style={{ width: `${ansBoxW}px` }}
                                        className={`relative shrink-0 h-14 sm:h-16 rounded-2xl border-2 flex items-center justify-center px-1.5 transition-all ${
                                            answerStatus === 'correct'
                                                ? 'border-emerald-400 bg-emerald-500/30 shadow-[0_0_18px_rgba(16,185,129,0.5)]'
                                                : answerStatus === 'wrong'
                                                    ? 'border-rose-400 bg-rose-500/30 shadow-[0_0_18px_rgba(244,63,94,0.5)]'
                                                    : 'border-amber-300 bg-amber-400/20'
                                        }`}
                                    >
                                        {jumpStep > 1 && (
                                            <span
                                                className={`absolute -top-2.5 left-1/2 -translate-x-1/2 px-1.5 py-0.2 rounded-full text-[9px] font-black shadow whitespace-nowrap ${
                                                    groupBadgeColors[seq.length % jumpStep]
                                                }`}
                                            >
                                                {groupNames[seq.length % jumpStep]}
                                            </span>
                                        )}
                                        {currentQ?.isFraction ? (() => {
                                            const [ansTop, ansBot] = splitFractionPair(answerInput);
                                            return (
                                                <div className="flex flex-col items-center w-full">
                                                    <input
                                                        ref={(el) => { inputRefs.current['1-ans'] = el; }}
                                                        type="text"
                                                        inputMode="text"
                                                        value={ansTop}
                                                        disabled={questionLocked}
                                                        onFocus={() => setFocusedCell({ row: 1, idx: 0, part: 'num' })}
                                                        onChange={(e) => setAnswerInput(`${e.target.value}|${ansBot}`)}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter') {
                                                                e.preventDefault();
                                                                const botEl = inputRefs.current['1-ans-den'];
                                                                if (botEl && !ansBot.trim()) botEl.focus();
                                                                else confirmCell(1, 0);
                                                            }
                                                        }}
                                                        placeholder="?"
                                                        className="w-full bg-transparent text-center font-black text-xs sm:text-sm text-white placeholder:text-amber-200 focus:outline-none leading-tight"
                                                    />
                                                    <span className="w-9 h-[2px] bg-white/80 my-0.5" />
                                                    <input
                                                        ref={(el) => { inputRefs.current['1-ans-den'] = el; }}
                                                        type="text"
                                                        inputMode="text"
                                                        value={ansBot}
                                                        disabled={questionLocked}
                                                        onFocus={() => setFocusedCell({ row: 1, idx: 0, part: 'den' })}
                                                        onChange={(e) => setAnswerInput(`${ansTop}|${e.target.value}`)}
                                                        onKeyDown={(e) => handleKeyDownCell(e, 1, 0)}
                                                        placeholder="?"
                                                        className="w-full bg-transparent text-center font-black text-xs sm:text-sm text-white placeholder:text-amber-200 focus:outline-none leading-tight"
                                                    />
                                                </div>
                                            );
                                        })() : (
                                            <input
                                                ref={(el) => { inputRefs.current['1-ans'] = el; }}
                                                type="text"
                                                inputMode="text"
                                                value={answerInput}
                                                disabled={questionLocked}
                                                onFocus={() => setFocusedCell({ row: 1, idx: 0 })}
                                                onChange={(e) => setAnswerInput(e.target.value)}
                                                onKeyDown={(e) => handleKeyDownCell(e, 1, 0)}
                                                placeholder="?"
                                                className="w-full bg-transparent text-center font-black text-base sm:text-xl text-white placeholder:text-amber-200 focus:outline-none"
                                            />
                                        )}
                                    </div>
                                </div>

                                {/* ROW 2: Centered Frequency / Step Boxes + Animated SVG Connecting Arcs */}
                                <div className="relative" style={{ width: `${totalGridW}px`, height: `${connectorsAreaH}px` }}>
                                    <svg
                                        width={totalGridW}
                                        height={connectorsAreaH}
                                        className="absolute inset-0 pointer-events-none overflow-visible"
                                    >
                                        {seq.map((_, idx) => {
                                            const targetIdx = idx + jumpStep;
                                            if (targetIdx > seq.length) return null;
                                            const x1 = getBoxCenterX(idx);
                                            const x2 = getBoxCenterX(targetIdx);
                                            const xm = (x1 + x2) / 2;
                                            const laneIdx = jumpStep === 1 ? 0 : idx % jumpStep;
                                            const ym = 20 + laneIdx * laneH + 17;
                                            const st = row2Status[idx];
                                            const strokeColor =
                                                st === 'correct'
                                                    ? '#34d399'
                                                    : st === 'wrong'
                                                        ? '#fb7185'
                                                        : groupColors[idx % jumpStep];
                                            const isFocused = focusedCell?.row === 2 && focusedCell?.idx === idx;

                                            return (
                                                <g key={`arc-${idx}`} opacity={st || isFocused ? 0.95 : 0.65}>
                                                    <path
                                                        d={`M ${x1} 2 Q ${x1} ${ym}, ${xm} ${ym} Q ${x2} ${ym}, ${x2} 2`}
                                                        fill="none"
                                                        stroke={strokeColor}
                                                        strokeWidth={isFocused ? 2.6 : 2}
                                                        strokeDasharray="6 5"
                                                        style={{ animation: 'nsDashFlow 1.2s linear infinite' }}
                                                    />
                                                    <circle cx={x1} cy={3} r={3} fill={strokeColor} />
                                                    <circle cx={x2} cy={3} r={3} fill={strokeColor} />
                                                </g>
                                            );
                                        })}
                                    </svg>

                                    {seq.map((_, idx) => {
                                        const targetIdx = idx + jumpStep;
                                        if (targetIdx > seq.length) return null;
                                        const x1 = getBoxCenterX(idx);
                                        const x2 = getBoxCenterX(targetIdx);
                                        const xm = (x1 + x2) / 2;
                                        const laneIdx = jumpStep === 1 ? 0 : idx % jumpStep;
                                        const topY = 18 + laneIdx * laneH;
                                        const st = row2Status[idx];
                                        const targetLabel = targetIdx === seq.length ? '?' : `#${targetIdx + 1}`;

                                        return (
                                            <div
                                                key={idx}
                                                style={{
                                                    left: `${xm - stepBoxW / 2}px`,
                                                    top: `${topY}px`,
                                                    width: `${stepBoxW}px`,
                                                }}
                                                className="absolute z-10 flex flex-col items-center"
                                            >
                                                {jumpStep > 1 && (
                                                    <span className="text-[9px] font-black leading-none mb-0.5 px-1.5 py-0.5 rounded bg-slate-950/90 text-white/85 border border-white/15">
                                                        #{idx + 1}→{targetLabel}
                                                    </span>
                                                )}
                                                <div
                                                    className={`w-full flex items-center gap-1 rounded-xl border-2 px-1.5 py-1 bg-slate-950/90 shadow-lg transition-all ${
                                                        st === 'correct'
                                                            ? 'border-emerald-400 bg-emerald-950/90'
                                                            : st === 'wrong'
                                                                ? 'border-rose-400 bg-rose-950/90'
                                                                : focusedCell?.row === 2 && focusedCell?.idx === idx
                                                                    ? 'border-amber-300'
                                                                    : 'border-white/30'
                                                    }`}
                                                >
                                                    {currentQ?.isFraction ? (() => {
                                                        const [topVal, botVal] = splitFractionPair(row2Inputs[idx] || '');
                                                        return (
                                                            <div className="flex-1 min-w-0 flex flex-col items-center">
                                                                <input
                                                                    ref={(el) => { inputRefs.current[`2-${idx}`] = el; }}
                                                                    type="text"
                                                                    inputMode="text"
                                                                    value={topVal}
                                                                    disabled={questionLocked}
                                                                    onFocus={() => setFocusedCell({ row: 2, idx, part: 'num' })}
                                                                    onChange={(e) => {
                                                                        const next = [...row2Inputs];
                                                                        next[idx] = `${e.target.value}|${botVal}`;
                                                                        setRow2Inputs(next);
                                                                    }}
                                                                    onKeyDown={(e) => {
                                                                        if (e.key === 'Enter') {
                                                                            e.preventDefault();
                                                                            const botEl = inputRefs.current[`2-${idx}-den`];
                                                                            if (botEl && !botVal.trim()) botEl.focus();
                                                                            else confirmCell(2, idx);
                                                                        }
                                                                    }}
                                                                    className="w-full min-w-0 bg-transparent text-center font-extrabold text-[11px] text-white focus:outline-none leading-tight"
                                                                />
                                                                <span className="w-8 h-[1.5px] bg-white/50 my-0.5" />
                                                                <input
                                                                    ref={(el) => { inputRefs.current[`2-${idx}-den`] = el; }}
                                                                    type="text"
                                                                    inputMode="text"
                                                                    value={botVal}
                                                                    disabled={questionLocked}
                                                                    onFocus={() => setFocusedCell({ row: 2, idx, part: 'den' })}
                                                                    onChange={(e) => {
                                                                        const next = [...row2Inputs];
                                                                        next[idx] = `${topVal}|${e.target.value}`;
                                                                        setRow2Inputs(next);
                                                                    }}
                                                                    onKeyDown={(e) => handleKeyDownCell(e, 2, idx)}
                                                                    className="w-full min-w-0 bg-transparent text-center font-extrabold text-[11px] text-white focus:outline-none leading-tight"
                                                                />
                                                            </div>
                                                        );
                                                    })() : (
                                                        <input
                                                            ref={(el) => { inputRefs.current[`2-${idx}`] = el; }}
                                                            type="text"
                                                            inputMode="text"
                                                            value={row2Inputs[idx] || ''}
                                                            disabled={questionLocked}
                                                            onFocus={() => setFocusedCell({ row: 2, idx })}
                                                            onChange={(e) => {
                                                                const next = [...row2Inputs];
                                                                next[idx] = e.target.value;
                                                                setRow2Inputs(next);
                                                            }}
                                                            onKeyDown={(e) => handleKeyDownCell(e, 2, idx)}
                                                            className="w-full min-w-0 bg-transparent text-center font-extrabold text-xs text-white focus:outline-none"
                                                        />
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={() => confirmCell(2, idx)}
                                                        disabled={questionLocked}
                                                        className="shrink-0 w-5 h-5 rounded-md bg-emerald-500/85 hover:bg-emerald-400 text-slate-950 flex items-center justify-center cursor-pointer"
                                                        title="คำนวณ / ตรวจค่า"
                                                    >
                                                        <Check size={12} strokeWidth={3} />
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                {/* ROW 3: Optional 2nd-order difference row */}
                                {visibleExtraRows >= 1 && (
                                    <div className="flex items-center gap-2 sm:gap-3 pl-16 sm:pl-20">
                                        {row3Inputs.map((val, idx) => {
                                            const st = row3Status[idx];
                                            return (
                                                <div
                                                    key={idx}
                                                    className={`w-16 sm:w-20 flex items-center gap-1 rounded-xl border-2 px-1.5 py-1 transition-all ${
                                                        st === 'correct'
                                                            ? 'border-emerald-400 bg-emerald-500/20'
                                                            : st === 'wrong'
                                                                ? 'border-rose-400 bg-rose-500/20'
                                                                : st === 'evaluated'
                                                                    ? 'border-sky-400 bg-sky-500/20'
                                                                    : 'border-white/20 bg-white/5'
                                                    }`}
                                                >
                                                    <input
                                                        ref={(el) => { inputRefs.current[`3-${idx}`] = el; }}
                                                        type="text"
                                                        inputMode="text"
                                                        value={val}
                                                        disabled={questionLocked}
                                                        onFocus={() => setFocusedCell({ row: 3, idx })}
                                                        onChange={(e) => {
                                                            const next = [...row3Inputs];
                                                            next[idx] = e.target.value;
                                                            setRow3Inputs(next);
                                                        }}
                                                        onKeyDown={(e) => handleKeyDownCell(e, 3, idx)}
                                                        className="w-full min-w-0 bg-transparent text-center font-bold text-xs sm:text-sm text-white focus:outline-none"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => confirmCell(3, idx)}
                                                        disabled={questionLocked}
                                                        className="shrink-0 w-5 h-5 rounded-md bg-sky-400/80 hover:bg-sky-300 text-slate-950 flex items-center justify-center cursor-pointer"
                                                        title="คำนวณ"
                                                    >
                                                        <Check size={12} strokeWidth={3} />
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}

                                {/* ROW 4: Optional 3rd-order difference row */}
                                {visibleExtraRows >= 2 && (
                                    <div className="flex items-center gap-2 sm:gap-3 pl-24 sm:pl-30">
                                        {row4Inputs.map((val, idx) => {
                                            const st = row4Status[idx];
                                            return (
                                                <div
                                                    key={idx}
                                                    className={`w-16 sm:w-20 flex items-center gap-1 rounded-xl border-2 px-1.5 py-1 transition-all ${
                                                        st === 'correct'
                                                            ? 'border-emerald-400 bg-emerald-500/20'
                                                            : st === 'wrong'
                                                                ? 'border-rose-400 bg-rose-500/20'
                                                                : st === 'evaluated'
                                                                    ? 'border-purple-400 bg-purple-500/20'
                                                                    : 'border-white/20 bg-white/5'
                                                    }`}
                                                >
                                                    <input
                                                        ref={(el) => { inputRefs.current[`4-${idx}`] = el; }}
                                                        type="text"
                                                        inputMode="text"
                                                        value={val}
                                                        disabled={questionLocked}
                                                        onFocus={() => setFocusedCell({ row: 4, idx })}
                                                        onChange={(e) => {
                                                            const next = [...row4Inputs];
                                                            next[idx] = e.target.value;
                                                            setRow4Inputs(next);
                                                        }}
                                                        onKeyDown={(e) => handleKeyDownCell(e, 4, idx)}
                                                        className="w-full min-w-0 bg-transparent text-center font-bold text-xs sm:text-sm text-white focus:outline-none"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => confirmCell(4, idx)}
                                                        disabled={questionLocked}
                                                        className="shrink-0 w-5 h-5 rounded-md bg-purple-400/80 hover:bg-purple-300 text-slate-950 flex items-center justify-center cursor-pointer"
                                                        title="คำนวณ"
                                                    >
                                                        <Check size={12} strokeWidth={3} />
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>
                            );
                        })()}

                        {/* Mobile-Friendly Calculator Quick Bar (collapsible, hidden when capturing PNG) */}
                        <div data-no-capture="true" className="space-y-1.5">
                            {!showCalcBar ? (
                                <div className="flex justify-end">
                                    <button
                                        type="button"
                                        onClick={() => setShowCalcBar(true)}
                                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-slate-950/60 hover:bg-slate-900 px-3 py-1.5 text-xs font-bold text-white/85 cursor-pointer"
                                    >
                                        <Calculator size={14} className="text-emerald-300" />
                                        <span>เปิดแถบเครื่องคิดเลข (+ - × ÷)</span>
                                    </button>
                                </div>
                            ) : (
                                <div className="rounded-2xl border border-white/15 bg-slate-950/50 p-2.5 flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        {['+', '-', '*', '/', '(', ')'].map((op) => (
                                            <button
                                                key={op}
                                                type="button"
                                                onMouseDown={(e) => e.preventDefault()}
                                                onClick={() => handleQuickCalcKey(op)}
                                                className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 font-black text-base flex items-center justify-center cursor-pointer"
                                            >
                                                {op === '*' ? '×' : op === '/' ? '÷' : op}
                                            </button>
                                        ))}
                                        <button
                                            type="button"
                                            onMouseDown={(e) => e.preventDefault()}
                                            onClick={() => handleQuickCalcKey('BACK')}
                                            className="px-2.5 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1 cursor-pointer"
                                        >
                                            <Delete size={14} />
                                        </button>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            onMouseDown={(e) => e.preventDefault()}
                                            onClick={() => handleQuickCalcKey('OK')}
                                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 px-4 h-9 text-xs sm:text-sm font-black cursor-pointer"
                                        >
                                            <Check size={16} strokeWidth={3} />
                                            <span>คำนวณ / ตกลง</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setShowCalcBar(false)}
                                            className="px-2.5 h-9 rounded-xl border border-white/15 bg-white/5 hover:bg-white/15 text-xs font-bold text-white/75 cursor-pointer"
                                            title="ซ่อนแถบเครื่องคิดเลข"
                                        >
                                            ซ่อน
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* D1 Multiple-Choice Quick Answer Buttons */}
                        <div className="space-y-2 pt-1">
                            <div className="text-xs font-bold text-white/75 flex items-center gap-1.5">
                                <HelpCircle size={13} className="text-amber-300" />
                                <span>หรือเลือกคำตอบของช่อง ? ด้านบนเพื่อส่งข้อนี้ทันที:</span>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                {(currentQ?.choices || []).map((ch, idx) => (
                                    <button
                                        key={idx}
                                        type="button"
                                        disabled={questionLocked}
                                        onClick={() => handleChoicePick(ch)}
                                        className="rounded-2xl border border-white/20 bg-white/10 hover:bg-amber-400 hover:text-slate-950 hover:border-amber-300 py-3 px-4 font-black text-base transition-all cursor-pointer disabled:opacity-50"
                                    >
                                        {ch}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Clean Watermark Footer for Screenshots */}
                        <div className="pt-3 border-t border-white/10 flex items-center justify-between text-[11px] text-white/60 font-semibold">
                            <span>ฝึกทำอนุกรม ก.พ. พร้อมเครื่องคิดเลข &amp; แข่งบอท</span>
                            <span className="text-emerald-300 font-bold">preexam.online/arcade/number-series</span>
                        </div>
                    </div>
                </div>

                {/* Right: Live Scoreboard */}
                <aside className="lg:col-span-4 rounded-3xl border border-white/20 bg-white/10 backdrop-blur-xl p-4 sm:p-5 shadow-2xl space-y-3">
                    <div className="flex items-center justify-between">
                        <h2 className="text-base font-black flex items-center gap-2">
                            <Layers size={17} className="text-amber-300" />
                            <span>สกอร์บอร์ดเรียลไทม์</span>
                        </h2>
                        <span className="text-[11px] font-bold text-emerald-300">อันดับ 1 ชนะ!</span>
                    </div>

                    <div className="space-y-2">
                        {sortedLeaderboard.map((p, idx) => {
                            const pct = Math.min(100, Math.round((p.progress / totalQuestions) * 100));
                            return (
                                <div
                                    key={p.id}
                                    className={`rounded-2xl p-3 border transition-all ${
                                        !p.is_bot
                                            ? 'bg-emerald-500/20 border-emerald-400/50'
                                            : 'bg-white/5 border-white/10'
                                    }`}
                                >
                                    <div className="flex items-center justify-between gap-2 text-sm">
                                        <div className="flex items-center gap-2 font-bold min-w-0">
                                            <span className="w-5 text-center font-black text-amber-300">
                                                {idx === 0 ? '👑' : `#${idx + 1}`}
                                            </span>
                                            {p.is_bot ? <Bot size={14} className="text-sky-300 shrink-0" /> : <User size={14} className="text-emerald-300 shrink-0" />}
                                            <span className="truncate">{p.name}</span>
                                        </div>
                                        <span className="font-black text-amber-300 shrink-0">
                                            {p.score.toLocaleString()}
                                        </span>
                                    </div>
                                    <div className="mt-2 flex items-center gap-2">
                                        <div className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden">
                                            <div
                                                className={`h-full transition-all duration-500 ${
                                                    !p.is_bot ? 'bg-emerald-400' : 'bg-sky-400'
                                                }`}
                                                style={{ width: `${pct}%` }}
                                            />
                                        </div>
                                        <span className="text-[11px] font-bold text-white/75">
                                            {p.progress}/{totalQuestions}
                                        </span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </aside>
            </div>
        </div>
    );
}
