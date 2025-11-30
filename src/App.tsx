import React, { useState, useEffect, useRef } from 'react';
import { Trash2, Upload, Crosshair, Users, AlertCircle, Download, ArrowLeftRight, FileUp } from 'lucide-react';

const STORAGE_KEY = 'pdf_walkers_v6_final';

const COLORS = {
  sky: '#87CEEB',
  road: '#2A2A2A',
  sidewalk: '#999999',
  building: ['#555566', '#665555', '#556655', '#606080', '#4A4A6A'],
  bones: '#EEEEEE',
  blood: '#AA0000',
  textBg: 'rgba(0, 0, 0, 0.8)',
  text: '#FFFFFF',
};

const SKIN_TONES = ['#FFDCB1', '#E0AC69', '#8D5524', '#C68642', '#F1C27D', '#FFAD60'];
const HAIR_COLORS = ['#000000', '#4A321F', '#B55239', '#E6CEA0', '#555555', '#F0E68C'];

type Gender = 'male' | 'female';
type HairStyle = 'bald' | 'short' | 'spikey' | 'parted' | 'long' | 'ponytail' | 'bob' | 'afro';
type Accessory = 'none' | 'glasses' | 'beard' | 'necklace';

interface Walker {
  id: string;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  gender: Gender;
  skinColor: string;
  hairColor: string;
  hairStyle: HairStyle;
  accessory: Accessory;
  heightMod: number;
  widthMod: number;
  scale: number;
  walkingFrame: number;
  targetX: number;
  state: 'idle' | 'walking';
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  type: 'bone' | 'blood' | 'smoke';
  rotation: number;
  rotSpeed: number;
  scale: number;
}

interface Car {
  x: number;
  y: number;
  speed: number;
  color: string;
  width: number;
  type: 'sedan' | 'truck';
  headlights: boolean;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const requestRef = useRef<number>();

  const walkersRef = useRef<Walker[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const carsRef = useRef<Car[]>([]);

  const mouseRef = useRef({ x: 0, y: 0 });
  const cameraRef = useRef({ x: 0, targetX: 0 });
  const keysRef = useRef<{ [key: string]: boolean }>({});

  const [count, setCount] = useState(0);
  const [mode, setMode] = useState<'view' | 'aim'>('view');
  const [shake, setShake] = useState(0);
  const [bloodOverlay, setBloodOverlay] = useState(0);

  const detectGender = (filename: string): Gender => {
    const clean = filename.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

    const maleKeywords = [
      'homem', 'man', 'male', 'menino', 'boy', 'pai', 'sr', 'mr', 'senhor', 'dr',
      'joao', 'pedro', 'carlos', 'lucas', 'gabriel', 'paulo', 'matheus', 'felipe',
      'bruno', 'rodrigo', 'gustavo', 'andre', 'marcos', 'rafael', 'daniel', 'marcelo',
      'eduardo', 'guilherme', 'leandro', 'tiago', 'ricardo', 'luciano', 'jorge',
      'fernando', 'fabio', 'leonardo', 'alexandre', 'caio', 'vitor', 'thiago',
      'avô', 'tio', 'filho', 'neto', 'sobrinho', 'marido', 'namorado',
    ];

    const femaleKeywords = [
      'mulher', 'woman', 'female', 'menina', 'girl', 'mae', 'sra', 'mrs', 'ms', 'senhora', 'dra',
      'maria', 'ana', 'julia', 'clara', 'fernanda', 'patricia', 'aline', 'sandra',
      'camila', 'amanda', 'bruna', 'jessica', 'leticia', 'beatriz', 'larissa', 'mariana',
      'vanessa', 'carol', 'caroline', 'carolina', 'dani', 'daniela', 'gabriela', 'renata',
      'avó', 'tia', 'filha', 'neta', 'sobrinha', 'esposa', 'namorada',
    ];

    if (maleKeywords.some(k => clean.includes(k))) return 'male';
    if (femaleKeywords.some(k => clean.includes(k))) return 'female';

    return Math.random() > 0.5 ? 'male' : 'female';
  };

  const getRandomHair = (gender: Gender): HairStyle => {
    if (gender === 'male') {
      const styles: HairStyle[] = ['bald', 'short', 'spikey', 'parted', 'afro'];
      return styles[Math.floor(Math.random() * styles.length)];
    } else {
      const styles: HairStyle[] = ['long', 'ponytail', 'bob', 'afro', 'short'];
      return styles[Math.floor(Math.random() * styles.length)];
    }
  };

  const getRandomAccessory = (gender: Gender): Accessory => {
    const chance = Math.random();
    if (chance > 0.7) {
      if (gender === 'male') {
        return Math.random() > 0.5 ? 'beard' : 'glasses';
      } else {
        return Math.random() > 0.5 ? 'necklace' : 'glasses';
      }
    }
    return 'none';
  };

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          walkersRef.current = parsed.map((w: any) => ({
            ...w,
            targetX: w.targetX || w.x,
            state: 'walking',
            skinColor: w.skinColor || SKIN_TONES[0],
            hairStyle: w.hairStyle || 'short',
            accessory: w.accessory || 'none',
            hairColor: w.hairColor || '#000',
            heightMod: w.heightMod || 1,
            widthMod: w.widthMod || 1,
          }));
          setCount(parsed.length);
        }
      } catch (e) {
        console.error('Erro no save', e);
      }
    }

    for (let i = 0; i < 10; i++) spawnCar(Math.random() * 2000);

    const handleKeyDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return;
      cameraRef.current.targetX += e.deltaY;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('wheel', handleWheel, { passive: false });

    requestRef.current = requestAnimationFrame(gameLoop);

    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('wheel', handleWheel);
    };
  }, []);

  const saveGame = () => {
    const data = walkersRef.current;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    setCount(data.length);
  };

  const downloadJSON = () => {
    const dataStr =
      'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(walkersRef.current, null, 2));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute('href', dataStr);
    downloadAnchorNode.setAttribute('download', 'cidade_dos_pdfs.json');
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  };

  const handleJsonUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = e => {
        try {
          const content = e.target?.result as string;
          const parsed = JSON.parse(content);
          if (Array.isArray(parsed)) {
            if (
              confirm(
                'Você quer SUBSTITUIR a cidade atual pelo backup? (Clique em Cancelar para apenas ADICIONAR os bonecos do backup)',
              )
            ) {
              walkersRef.current = parsed;
            } else {
              const newWalkers = parsed.map((w: any) => ({ ...w, id: crypto.randomUUID() }));
              walkersRef.current = [...walkersRef.current, ...newWalkers];
            }
            setCount(walkersRef.current.length);
            saveGame();
          } else {
            alert('Arquivo JSON inválido!');
          }
        } catch (err) {
          console.error(err);
          alert('Erro ao ler JSON. Verifique o formato.');
        }
      };
      reader.readAsText(file);
    }
    event.target.value = '';
  };

  const spawnCar = (xOffset = 0) => {
    const laneY = 380 + Math.random() * 100;
    carsRef.current.push({
      x: xOffset || -200,
      y: laneY,
      speed: 4 + Math.random() * 6,
      color: `hsl(${Math.random() * 360}, 50%, 40%)`,
      width: 100 + Math.random() * 60,
      type: Math.random() > 0.7 ? 'truck' : 'sedan',
      headlights: Math.random() > 0.5,
    });
  };

  const createExplosion = (x: number, y: number) => {
    for (let i = 0; i < 20; i++) {
      particlesRef.current.push({
        x,
        y: y - 50,
        vx: (Math.random() - 0.5) * 30,
        vy: (Math.random() - 1) * 25 - 10,
        life: 1.5,
        type: 'bone',
        rotation: Math.random() * Math.PI,
        rotSpeed: Math.random() - 0.5,
        scale: 0.8 + Math.random() * 0.5,
      });
    }
    for (let i = 0; i < 80; i++) {
      particlesRef.current.push({
        x,
        y: y - 50,
        vx: (Math.random() - 0.5) * 20,
        vy: (Math.random() - 0.5) * 20,
        life: 1.0 + Math.random() * 0.5,
        type: 'blood',
        rotation: 0,
        rotSpeed: 0,
        scale: 1 + Math.random() * 2,
      });
    }
    for (let i = 0; i < 10; i++) {
      particlesRef.current.push({
        x,
        y: y - 40,
        vx: (Math.random() - 0.5) * 10,
        vy: -5 - Math.random() * 5,
        life: 2.0,
        type: 'smoke',
        rotation: Math.random() * Math.PI,
        rotSpeed: 0.1,
        scale: 2 + Math.random() * 3,
      });
    }
    setShake(30);
    setBloodOverlay(0.6);
  };

  const gameLoop = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');

    if (canvas && ctx && containerRef.current) {
      if (canvas.width !== containerRef.current.clientWidth || canvas.height !== containerRef.current.clientHeight) {
        canvas.width = containerRef.current.clientWidth;
        canvas.height = containerRef.current.clientHeight;
      }
      const W = canvas.width;
      const H = canvas.height;

      if (bloodOverlay > 0) setBloodOverlay(b => Math.max(0, b - 0.02));

      const currentWorldW = Math.max(W, walkersRef.current.length * 100 + 800);

      if (keysRef.current['ArrowRight'] || keysRef.current['KeyD']) cameraRef.current.targetX += 20;
      if (keysRef.current['ArrowLeft'] || keysRef.current['KeyA']) cameraRef.current.targetX -= 20;

      cameraRef.current.targetX = Math.max(0, Math.min(cameraRef.current.targetX, currentWorldW - W));
      cameraRef.current.x += (cameraRef.current.targetX - cameraRef.current.x) * 0.1;
      const camX = cameraRef.current.x;

      if (shake > 0) setShake(s => Math.max(0, s - 1));
      const shakeX = (Math.random() - 0.5) * shake;
      const shakeY = (Math.random() - 0.5) * shake;

      ctx.save();
      ctx.translate(-camX + shakeX, shakeY);

      ctx.fillStyle = COLORS.sky;
      ctx.fillRect(camX, 0, W, H);

      const groundY = H * 0.55;
      const startBuilding = Math.floor(camX / 250) - 2;
      const endBuilding = Math.floor((camX + W) / 250) + 2;

      for (let i = startBuilding; i < endBuilding; i++) {
        const bx = i * 250;
        const seed = Math.sin(i * 999);
        const bHeight = 300 + Math.abs(seed) * 400;
        const bColor = COLORS.building[Math.abs(Math.floor(seed * 10)) % COLORS.building.length];

        ctx.fillStyle = bColor;
        ctx.fillRect(bx, groundY - bHeight, 250, bHeight + 200);

        ctx.fillStyle = seed > 0.1 ? '#FDFD96' : '#222';
        for (let wy = groundY - bHeight + 30; wy < groundY; wy += 60) {
          if (Math.sin(wy * i) > -0.4) {
            ctx.fillRect(bx + 40, wy, 50, 40);
            ctx.fillRect(bx + 140, wy, 50, 40);
          }
        }
      }

      ctx.fillStyle = COLORS.road;
      ctx.fillRect(camX - 100, groundY, W + 200, H - groundY);

      ctx.fillStyle = '#FFD700';
      ctx.globalAlpha = 0.8;
      const dashStart = Math.floor(camX / 200) * 200;
      for (let dash = dashStart; dash < camX + W + 200; dash += 200) {
        ctx.fillRect(dash, groundY + 130, 100, 8);
      }
      ctx.globalAlpha = 1.0;

      carsRef.current.forEach(car => {
        car.x += car.speed;
        if (car.x > camX + W + 500) {
          car.x = camX - 800 - Math.random() * 600;
          car.color = `hsl(${Math.random() * 360}, 70%, 50%)`;
          car.speed = 4 + Math.random() * 6;
          car.headlights = Math.random() > 0.5;
        }
        if (car.x < camX - 1000) car.x = camX - 200;

        drawCar(ctx, car);
      });

      const sidewalkTop = groundY + 160;
      ctx.fillStyle = COLORS.sidewalk;
      ctx.fillRect(camX - 100, sidewalkTop, W + 200, H - sidewalkTop);

      ctx.strokeStyle = '#666';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const tileStart = Math.floor(camX / 100) * 100;
      for (let tile = tileStart; tile < camX + W + 100; tile += 100) {
        ctx.moveTo(tile, sidewalkTop);
        ctx.lineTo(tile, H);
      }
      ctx.stroke();

      const walkTop = sidewalkTop + 10;
      const walkBottom = H - 20;

      walkersRef.current.forEach((w, i) => {
        if (Math.random() < 0.005) {
          const moveDir = Math.random() > 0.5 ? 1 : -1;
          w.targetX = w.x + moveDir * (300 + Math.random() * 900);
          w.state = 'walking';
        }

        if (w.state === 'walking') {
          const dx = w.targetX - w.x;
          if (Math.abs(dx) > 10) {
            w.vx += Math.sign(dx) * 0.1;
          } else {
            w.vx *= 0.8;
          }
        }

        if (Math.random() < 0.02) w.vy += (Math.random() - 0.5) * 0.5;

        w.vx = Math.max(-2.5, Math.min(2.5, w.vx));
        w.vy = Math.max(-1, Math.min(1, w.vy));

        w.x += w.vx;
        w.y += w.vy;

        if (w.x < 50) {
          w.x = 50;
          w.vx *= -1;
          w.targetX = w.x + 300;
        }
        if (w.x > currentWorldW - 50) {
          w.x = currentWorldW - 50;
          w.vx *= -1;
          w.targetX = w.x - 300;
        }
        if (w.y < walkTop) {
          w.y = walkTop;
          w.vy *= -1;
        }
        if (w.y > walkBottom) {
          w.y = walkBottom;
          w.vy *= -1;
        }

        for (let j = i + 1; j < walkersRef.current.length; j++) {
          const other = walkersRef.current[j];
          const dx = other.x - w.x;
          const dy = other.y - w.y;
          const distSq = dx * dx + dy * dy;

          if (distSq < 2500) {
            const angle = Math.atan2(dy, dx);
            const force = 0.05;
            w.vx -= Math.cos(angle) * force;
            w.vy -= Math.sin(angle) * force;
            other.vx += Math.cos(angle) * force;
            other.vy += Math.sin(angle) * force;
          }
        }

        if (Math.abs(w.vx) > 0.05 || Math.abs(w.vy) > 0.05) {
          w.walkingFrame += 0.3;
        }

        if (w.x > camX - 150 && w.x < camX + W + 150) {
          drawWalkerFront(ctx, w);
        }
      });

      particlesRef.current.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.5;
        p.life -= 0.015;
        p.rotation += p.rotSpeed;

        if (p.y > H - 10) {
          p.y = H - 10;
          p.vy *= -0.5;
          p.vx *= 0.8;
        }

        if (p.life > 0 && p.x > camX - 100 && p.x < camX + W + 100) {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.scale(p.scale, p.scale);

          if (p.type === 'bone') {
            ctx.fillStyle = '#EEEEEE';
            ctx.beginPath();
            ctx.moveTo(-6, -2);
            ctx.lineTo(6, -2);
            ctx.lineTo(6, 2);
            ctx.lineTo(-6, 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(-7, -3, 3, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(-7, 3, 3, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(7, -3, 3, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(7, 3, 3, 0, Math.PI * 2);
            ctx.fill();
          } else if (p.type === 'smoke') {
            ctx.fillStyle = `rgba(100, 100, 100, ${p.life * 0.5})`;
            ctx.beginPath();
            ctx.arc(0, 0, 10, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = `rgba(180, 0, 0, ${p.life})`;
            ctx.beginPath();
            ctx.arc(0, 0, 4, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      });
      particlesRef.current = particlesRef.current.filter(p => p.life > 0);

      ctx.restore();

      if (bloodOverlay > 0) {
        ctx.save();
        ctx.fillStyle = `rgba(200, 0, 0, ${bloodOverlay * 0.5})`;
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = `rgba(150, 0, 0, ${bloodOverlay})`;
        ctx.beginPath();
        ctx.arc(W * 0.2, H * 0.3, 30, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(W * 0.8, H * 0.6, 50, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(W * 0.5, H * 0.5, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    requestRef.current = requestAnimationFrame(gameLoop);
  };

  const drawCar = (ctx: CanvasRenderingContext2D, car: Car) => {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(car.x + 10, car.y + 10, car.width, 40);

    ctx.fillStyle = car.color;
    if (car.type === 'truck') {
      ctx.fillRect(car.x, car.y - 45, car.width, 60);
      ctx.fillStyle = '#222';
      ctx.fillRect(car.x + car.width - 45, car.y - 35, 35, 25);
      ctx.fillStyle = '#666';
      ctx.fillRect(car.x + car.width - 5, car.y, 5, 20);
    } else {
      (ctx as any).beginPath();
      (ctx as any).roundRect(car.x, car.y, car.width, 35, 8);
      ctx.fillRect(car.x + 15, car.y - 15, car.width - 35, 15);
      ctx.fill();
      ctx.fillStyle = '#88CCFF';
      ctx.fillRect(car.x + 20, car.y - 12, car.width - 45, 10);
    }
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.arc(car.x + 25, car.y + 35, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(car.x + car.width - 25, car.y + 35, 10, 0, Math.PI * 2);
    ctx.fill();

    if (car.headlights) {
      ctx.fillStyle = 'rgba(255, 255, 200, 0.6)';
      ctx.beginPath();
      ctx.moveTo(car.x + car.width, car.y + 10);
      ctx.lineTo(car.x + car.width + 150, car.y - 20);
      ctx.lineTo(car.x + car.width + 150, car.y + 60);
      ctx.lineTo(car.x + car.width, car.y + 25);
      ctx.fill();
    }
  };

  const drawWalkerFront = (ctx: CanvasRenderingContext2D, w: Walker) => {
    ctx.save();
    ctx.translate(w.x, w.y);

    const sway = Math.sin(w.walkingFrame) * 5;
    const bounce = Math.abs(Math.sin(w.walkingFrame)) * 4;

    const scale = 0.8 + (w.y / 1000) * 0.4;
    ctx.scale(scale * w.widthMod, scale * w.heightMod);

    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 24, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(sway * 0.01);

    ctx.fillStyle = '#1a1a1a';
    const legL_Y = Math.sin(w.walkingFrame) > 0 ? -bounce : 0;
    const legR_Y = Math.sin(w.walkingFrame) < 0 ? -bounce : 0;

    ctx.fillRect(-10, -25 + legL_Y, 8, 25);
    ctx.fillRect(2, -25 + legR_Y, 8, 25);

    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.ellipse(-6, 0 + legL_Y, 6, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(6, 0 + legR_Y, 6, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    if (w.gender === 'male') {
      ctx.fillStyle = w.color;
      ctx.fillRect(-14, -55 - bounce, 28, 30);

      if (w.hairColor === '#000000') {
        ctx.fillStyle = '#AA0000';
        ctx.beginPath();
        ctx.moveTo(0, -55 - bounce);
        ctx.lineTo(-3, -35 - bounce);
        ctx.lineTo(3, -35 - bounce);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(0,0,0,0.2)';
        ctx.fillRect(-1, -55 - bounce, 2, 30);
      }
    } else {
      ctx.fillStyle = w.color;
      ctx.beginPath();
      ctx.moveTo(-10, -55 - bounce);
      ctx.lineTo(10, -55 - bounce);
      ctx.lineTo(20, -20 - bounce);
      ctx.lineTo(-20, -20 - bounce);
      ctx.fill();
      if (w.accessory === 'necklace') {
        ctx.strokeStyle = '#FFD700';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -55 - bounce, 8, 0, Math.PI);
        ctx.stroke();
      }
    }

    ctx.strokeStyle = w.gender === 'male' ? w.color : w.skinColor;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    const armSway = Math.sin(w.walkingFrame) * 10;

    ctx.beginPath();
    ctx.moveTo(-14, -50 - bounce);
    ctx.lineTo(-20, -30 - bounce + armSway);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(14, -50 - bounce);
    ctx.lineTo(20, -30 - bounce - armSway);
    ctx.stroke();

    ctx.fillStyle = w.skinColor;
    ctx.beginPath();
    ctx.arc(-20, -30 - bounce + armSway, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(20, -30 - bounce - armSway, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = w.skinColor;
    ctx.beginPath();
    ctx.arc(0, -65 - bounce, 14, 0, Math.PI * 2);
    ctx.fill();

    if (w.accessory === 'beard') {
      ctx.fillStyle = w.hairColor;
      ctx.beginPath();
      ctx.arc(0, -62 - bounce, 14, 0, Math.PI);
      ctx.fill();
    }

    ctx.fillStyle = '#222';
    if (w.accessory === 'glasses') {
      ctx.strokeStyle = '#333';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-5, -66 - bounce, 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(5, -66 - bounce, 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-1, -66 - bounce);
      ctx.lineTo(1, -66 - bounce);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(-5, -66 - bounce, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(5, -66 - bounce, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    if (mode !== 'aim') {
      ctx.beginPath();
      ctx.arc(0, -60 - bounce, 5, 0, Math.PI, false);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(0, -58 - bounce, 3, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = w.hairColor;
    const hy = -68 - bounce;

    switch (w.hairStyle) {
      case 'bald':
        ctx.beginPath();
        ctx.arc(-14, hy + 5, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(14, hy + 5, 3, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'spikey':
        ctx.beginPath();
        ctx.moveTo(-12, hy);
        ctx.lineTo(0, hy - 15);
        ctx.lineTo(12, hy);
        ctx.fill();
        break;
      case 'afro':
        ctx.beginPath();
        ctx.arc(0, hy - 5, 18, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'parted':
        ctx.beginPath();
        ctx.arc(0, hy, 14, Math.PI, 0);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, hy - 5);
        ctx.lineTo(10, hy + 5);
        ctx.stroke();
        break;
      case 'long':
        ctx.beginPath();
        ctx.arc(0, hy, 14, Math.PI, 0);
        ctx.fill();
        ctx.fillRect(-16, hy, 32, 40);
        break;
      case 'ponytail':
        ctx.beginPath();
        ctx.arc(0, hy, 14, Math.PI, 0);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(12, hy + 5, 5, 10, 0.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'bob':
        ctx.beginPath();
        ctx.arc(0, hy, 14, Math.PI, 0);
        ctx.fill();
        ctx.fillRect(-15, hy, 30, 20);
        break;
      case 'short':
      default:
        ctx.beginPath();
        ctx.arc(0, hy, 14, Math.PI, 0);
        ctx.fill();
        break;
    }

    ctx.font = 'bold 14px Segoe UI, Arial';
    const text = w.name.length > 20 ? w.name.substring(0, 18) + '...' : w.name;
    const tm = ctx.measureText(text);
    const tw = tm.width + 16;
    ctx.fillStyle = COLORS.textBg;
    (ctx as any).beginPath();
    (ctx as any).roundRect(-tw / 2, -100 - bounce, tw, 20, 6);
    ctx.fill();

    ctx.fillStyle = COLORS.text;
    ctx.textAlign = 'center';
    ctx.fillText(text, 0, -85 - bounce);

    ctx.restore();
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      mouseRef.current = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    }
  };

  const handleCanvasClick = () => {
    if (mode !== 'aim') return;

    const worldMx = mouseRef.current.x + cameraRef.current.x;
    const worldMy = mouseRef.current.y;

    let hitIndex = -1;
    for (let i = walkersRef.current.length - 1; i >= 0; i--) {
      const w = walkersRef.current[i];
      if (worldMx >= w.x - 45 && worldMx <= w.x + 45 && worldMy >= w.y - 130 && worldMy <= w.y + 20) {
        hitIndex = i;
        break;
      }
    }

    if (hitIndex !== -1) {
      const target = walkersRef.current[hitIndex];
      createExplosion(target.x, target.y);
      walkersRef.current.splice(hitIndex, 1);
      saveGame();
    }
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files) {
      const newWalkers: Walker[] = [];
      const spawnXStart = Math.max(200, cameraRef.current.x + 300);

      Array.from(files).forEach((file, i) => {
        const gender = detectGender(file.name);
        newWalkers.push({
          id: crypto.randomUUID(),
          name: file.name,
          x: spawnXStart + i * 120,
          y: 500 + Math.random() * 150,
          vx: 0,
          vy: 0,
          color: `hsl(${Math.random() * 360}, 65%, 45%)`,
          gender,
          skinColor: SKIN_TONES[Math.floor(Math.random() * SKIN_TONES.length)],
          hairColor: HAIR_COLORS[Math.floor(Math.random() * HAIR_COLORS.length)],
          hairStyle: getRandomHair(gender),
          accessory: getRandomAccessory(gender),
          heightMod: 0.9 + Math.random() * 0.2,
          widthMod: 0.9 + Math.random() * 0.2,
          scale: 1,
          walkingFrame: Math.random() * 10,
          targetX: spawnXStart + i * 120,
          state: 'walking',
        });
      });

      const total = [...walkersRef.current, ...newWalkers];
      walkersRef.current = total;
      saveGame();
    }
    event.target.value = '';
  };

  const clearAll = () => {
    if (confirm('Resetar cidade?')) {
      walkersRef.current = [];
      cameraRef.current.targetX = 0;
      saveGame();
    }
  };

  return (
    <div
      className="flex flex-col h-screen w-full bg-slate-900 font-sans text-white overflow-hidden"
      ref={containerRef}
    >
      <div className="absolute top-0 left-0 w-full p-4 z-20 pointer-events-none flex justify-between items-start">
        <div className="flex flex-col gap-2 pointer-events-auto">
          <div className="bg-black/70 backdrop-blur-md p-3 rounded-xl border border-white/10 shadow-xl flex items-center gap-3">
            <div className="bg-blue-600 p-2 rounded-lg">
              <Users size={20} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-bold uppercase">HABITANTES</p>
              <p className="text-xl font-bold font-mono">{count}</p>
            </div>
          </div>
          {count > 0 && (
            <div className="bg-black/50 p-2 rounded-lg text-xs text-center border border-white/5 animate-pulse flex items-center gap-2 justify-center">
              <ArrowLeftRight size={14} /> Setas ou Mouse para explorar a rua infinita
            </div>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2 pointer-events-auto max-w-2xl">
          <label className="cursor-pointer bg-green-600 hover:bg-green-500 text-white px-4 py-3 rounded-lg font-bold flex items-center gap-2 shadow-lg active:scale-95 transition-all">
            <input type="file" multiple accept=".pdf" className="hidden" onChange={handleFileUpload} />
            <Upload size={18} /> <span className="hidden sm:inline">Add PDFs</span>
          </label>

          <button
            onClick={() => setMode(m => (m === 'view' ? 'aim' : 'view'))}
            className={`px-4 py-3 rounded-lg font-bold flex items-center gap-2 transition-all shadow-lg active:scale-95 ${
              mode === 'aim' ? 'bg-red-600 ring-2 ring-white animate-pulse' : 'bg-slate-700 hover:bg-slate-600'
            }`}
          >
            <Crosshair size={18} /> <span>{mode === 'aim' ? 'MIRAR' : 'Bazuca'}</span>
          </button>

          <div className="h-full w-px bg-white/20 mx-1"></div>

          <button
            onClick={downloadJSON}
            className="bg-blue-600 hover:bg-blue-500 p-3 rounded-lg"
            title="Baixar JSON"
          >
            <Download size={18} />
          </button>

          <label
            className="cursor-pointer bg-blue-800 hover:bg-blue-700 p-3 rounded-lg flex items-center justify-center transition-colors"
            title="Carregar JSON"
          >
            <input type="file" accept=".json" className="hidden" onChange={handleJsonUpload} />
            <FileUp size={18} />
          </label>

          <button
            onClick={clearAll}
            className="bg-red-900/80 hover:bg-red-700 p-3 rounded-lg"
            title="Reset"
          >
            <Trash2 size={18} />
          </button>
        </div>
      </div>

      {count === 0 && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-center pointer-events-none z-0 opacity-60">
          <div className="bg-black/40 p-8 rounded-3xl backdrop-blur-sm border border-white/10">
            <AlertCircle size={64} className="mx-auto mb-4 text-blue-300" />
            <h1 className="text-3xl font-bold mb-2">Rua Vazia</h1>
            <p className="text-gray-300">Faça upload de arquivos PDF para popular.</p>
          </div>
        </div>
      )}

      <canvas
        ref={canvasRef}
        className={`w-full h-full block touch-none ${
          mode === 'aim' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
        }`}
        onMouseMove={handleMouseMove}
        onClick={handleCanvasClick}
      />
    </div>
  );
}
