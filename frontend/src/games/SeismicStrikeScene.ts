import Phaser from 'phaser';
import { BaseMiniGameScene } from './BaseMiniGame';

/**
 * Seismic Strike — Mining Pit mini-game.
 * A pickaxe sweeps the rock face. Tap when it crosses the vein.
 * Perfect +3, Good +2, Miss resets combo. Every 5 hits grants +1.
 * Four successful hits crack the layer. Score is points / 60, capped at 100.
 */
interface RockLayer {
  speed: number;
  vein: number;
  multiplier: number;
  rock: number;
  veinColor: number;
  perfectColor: number;
}

const LAYERS: RockLayer[] = [
  { speed: 220, vein: 70, multiplier: 1.0, rock: 0x5c4a3a, veinColor: 0xc4a574, perfectColor: 0xffe08a },
  { speed: 280, vein: 54, multiplier: 1.25, rock: 0x4a3b32, veinColor: 0xd4894a, perfectColor: 0xffc48a },
  { speed: 340, vein: 40, multiplier: 1.5, rock: 0x3a3344, veinColor: 0x7ec8e3, perfectColor: 0xe8fbff },
];

const HITS_TO_CRACK = 4;
const PERFECT_POINTS = 3;
const GOOD_POINTS = 2;
const COMBO_EVERY = 5;
const SCORE_DIVISOR = 60;

export class SeismicStrikeScene extends BaseMiniGameScene {
  private layerIndex = 0;
  private direction = 1;
  private points = 0;
  private combo = 0;
  private layerHits = 0;
  private veinX = 240;
  private face!: Phaser.GameObjects.Rectangle;
  private veinBand!: Phaser.GameObjects.Rectangle;
  private perfectBand!: Phaser.GameObjects.Rectangle;
  private marker!: Phaser.GameObjects.Rectangle;
  private cracks!: Phaser.GameObjects.Graphics;
  private layerText!: Phaser.GameObjects.Text;
  private comboText!: Phaser.GameObjects.Text;
  private feedbackText!: Phaser.GameObjects.Text;

  constructor() {
    super('SeismicStrike');
  }

  create() {
    super.create();
    this.layerIndex = 0;
    this.direction = 1;
    this.points = 0;
    this.combo = 0;
    this.layerHits = 0;

    const width = this.scale.width;
    const height = this.scale.height;
    const centerY = height / 2 + 10;

    this.face = this.add.rectangle(width / 2, centerY, width - 24, 150, LAYERS[0].rock);
    this.veinBand = this.add.rectangle(width / 2, centerY, LAYERS[0].vein, 150, LAYERS[0].veinColor, 0.85);
    this.perfectBand = this.add.rectangle(width / 2, centerY, LAYERS[0].vein * 0.4, 150, LAYERS[0].perfectColor, 0.95);
    this.cracks = this.add.graphics();
    this.marker = this.add.rectangle(20, centerY, 8, 168, 0xf4f1ea);
    this.marker.setDepth(2);

    this.add.text(width / 2, 86, '⛏', { fontSize: '22px' }).setOrigin(0.5).setName('pick');

    this.add.text(width / 2, height - 28, 'Tap when the pickaxe crosses the vein', {
      fontSize: '14px',
      color: '#f4f1ea',
    }).setOrigin(0.5);

    this.layerText = this.add.text(width - 16, 16, '', {
      fontSize: '16px',
      color: '#d4a84b',
    }).setOrigin(1, 0);

    this.comboText = this.add.text(width - 16, 48, 'Combo 0', {
      fontSize: '16px',
      color: '#ffffff',
    }).setOrigin(1, 0);

    this.feedbackText = this.add.text(width / 2, centerY - 96, '', {
      fontSize: '22px',
      color: '#ffffff',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    this.placeVein();
    this.redrawFace();
    this.input.on('pointerdown', () => this.strike());
  }

  update(time: number, delta: number) {
    super.update(time, delta);
    if (this.isGameOver) return;

    const layer = LAYERS[this.layerIndex];
    this.marker.x += (layer.speed * delta) / 1000 * this.direction;

    const minX = 12;
    const maxX = this.scale.width - 12;
    if (this.marker.x >= maxX) {
      this.marker.x = maxX;
      this.direction = -1;
    } else if (this.marker.x <= minX) {
      this.marker.x = minX;
      this.direction = 1;
    }

    const pick = this.children.getByName('pick') as Phaser.GameObjects.Text | null;
    if (pick) {
      pick.x = this.marker.x;
    }
  }

  private currentLayer(): RockLayer {
    return LAYERS[this.layerIndex];
  }

  private placeVein() {
    const layer = this.currentLayer();
    const half = layer.vein / 2;
    const min = Math.ceil(half + 20);
    const max = Math.floor(this.scale.width - half - 20);
    this.veinX = Phaser.Math.Between(min, max);
  }

  private redrawFace() {
    const layer = this.currentLayer();
    const centerY = this.scale.height / 2 + 10;
    this.face.setFillStyle(layer.rock);
    this.veinBand.setPosition(this.veinX, centerY);
    this.veinBand.setSize(layer.vein, 150);
    this.veinBand.setFillStyle(layer.veinColor, 0.85);
    this.perfectBand.setPosition(this.veinX, centerY);
    this.perfectBand.setSize(layer.vein * 0.4, 150);
    this.perfectBand.setFillStyle(layer.perfectColor, 0.95);
    this.marker.y = centerY;
    this.layerText.setText(`Layer ${this.layerIndex + 1}/3  ×${layer.multiplier.toFixed(2)}`);
    this.comboText.setText(`Combo ${this.combo}`);
  }

  private syncScore() {
    const normalized = Math.min(100, Math.round((this.points / SCORE_DIVISOR) * 100));
    const scoreText = this.children.getByName('score') as Phaser.GameObjects.Text | null;
    if (scoreText) {
      scoreText.setText(`Score: ${normalized}`);
    }
    this.comboText.setText(`Combo ${this.combo}`);
  }

  private showFeedback(label: string, color: string) {
    this.feedbackText.setText(label);
    this.feedbackText.setColor(color);
  }

  private strike() {
    if (this.isGameOver) return;

    const layer = this.currentLayer();
    const distance = Math.abs(this.marker.x - this.veinX);
    const perfectHalf = (layer.vein * 0.4) / 2;
    const goodHalf = layer.vein / 2;

    if (distance <= perfectHalf) {
      this.registerHit(true);
    } else if (distance <= goodHalf) {
      this.registerHit(false);
    } else {
      this.combo = 0;
      this.syncScore();
      this.showFeedback('Miss', '#e07a5f');
    }
  }

  private registerHit(perfect: boolean) {
    const layer = this.currentLayer();
    let gained = (perfect ? PERFECT_POINTS : GOOD_POINTS) * layer.multiplier;
    this.combo += 1;
    if (this.combo % COMBO_EVERY === 0) {
      gained += 1;
    }
    this.points += gained;
    this.layerHits += 1;
    this.syncScore();

    if (perfect) {
      this.cameras.main.flash(100, 0, 255, 100);
      this.cameras.main.shake(140, 0.008);
      this.showFeedback('Perfect', '#9dffc8');
    } else {
      this.cameras.main.shake(90, 0.004);
      this.showFeedback('Good', '#ffe08a');
    }

    if (this.layerHits >= HITS_TO_CRACK) {
      this.crackFace();
      this.layerHits = 0;
      if (this.layerIndex < LAYERS.length - 1) {
        this.layerIndex += 1;
      }
      this.placeVein();
      this.redrawFace();
    }
  }

  private crackFace() {
    const y = this.scale.height / 2 + 10;
    const x = this.veinX;
    this.cracks.lineStyle(3, 0xf4f1ea, 0.9);
    this.cracks.beginPath();
    this.cracks.moveTo(x, y - 70);
    this.cracks.lineTo(x - 22, y - 24);
    this.cracks.lineTo(x + 10, y + 8);
    this.cracks.lineTo(x - 16, y + 70);
    this.cracks.strokePath();
    this.cameras.main.shake(180, 0.014);
    this.showFeedback('Crack!', '#ffffff');
  }

  protected calculateFinalScore(): number {
    return Math.min(100, Math.round((this.points / SCORE_DIVISOR) * 100));
  }
}
