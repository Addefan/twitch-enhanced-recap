// Shared drawing primitives for the 1600 × 2000 PNG.
export function createCanvas({ draw, channel }, checkCancelled) {
  const styles = getComputedStyle(document.documentElement);
  const color = (key) => styles.getPropertyValue("--" + key).trim();
  const paper = color("paper");
  const ink = color("ink");
  const accent = color("accent");
  const canvas = document.createElement("canvas");
  canvas.width = 1600;
  canvas.height = 2000;
  const context = canvas.getContext("2d");
  context.textAlign = "center";
  context.textBaseline = "middle";

  function rect(x, y, w, h, radius, color = paper) {
    context.fillStyle = color;
    context.beginPath();
    context.roundRect(x, y, w, h, radius);
    context.fill();
  }

  function font(size, weight) {
    context.font = `${weight} ${size}px "Instrument Sans", Inter, Arial, sans-serif`;
    context.letterSpacing = -0.025 * size + "px";
  }

  function text(value, x, y, size, weight = 550, color = ink, max = 1450) {
    font(size, weight);
    const width = context.measureText(value).width;
    if (width > max) font((size * max) / width, weight);
    context.fillStyle = color;
    context.fillText(value, x, y);
  }

  function airtime(value, x, y) {
    // Keep digits and smaller units on one baseline in either language.
    const parts = value.split(/( ?[a-zа-я]+)/gi);
    context.save();
    context.textAlign = "left";
    context.textBaseline = "alphabetic";
    const widths = parts.map((part, i) => {
      font(i % 2 ? 75 : 134, 560);
      return context.measureText(part).width;
    });
    const width = widths.reduce((sum, w) => sum + w, 0);
    const scale = Math.min(1, 423 / width);
    font(134, 560);
    context.translate(x, y);
    context.scale(scale, scale);
    const baseline = context.measureText("8").actualBoundingBoxAscent / 2;
    let left = -width / 2;
    context.fillStyle = ink;
    parts.forEach((part, i) => {
      font(i % 2 ? 75 : 134, 560);
      context.fillText(part, left, baseline);
      left += widths[i];
    });
    context.restore();
  }

  function pill(value, x, y, size = 28, max = 480) {
    font(size, 550);
    const w = Math.min(max, context.measureText(value).width + 44);
    rect(x - w / 2, y - 29, w, 58, 29, accent);
    text(value, x, y + 1, size, 550, ink, w - 30);
  }

  function star(x, y, size, angle = 0) {
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.beginPath();
    context.moveTo(0, -size);
    for (let i = 0; i < 4; i++) {
      context.quadraticCurveTo(size * 0.035, -size * 0.035, size, 0);
      context.rotate(Math.PI / 2);
    }
    context.shadowColor = "#dbf4ff";
    context.shadowBlur = 22;
    context.fillStyle = "#fff";
    context.fill();
    context.restore();
  }

  async function avatar(key, x, y, size) {
    checkCancelled();
    context.save();
    context.beginPath();
    context.arc(x, y, size / 2, 0, Math.PI * 2);
    context.clip();
    rect(x - size / 2, y - size / 2, size, size, 0, "#7424cf");
    if (!(await draw(context, "channels", key, x - size / 2, y - size / 2, size, size))) {
      checkCancelled();
      text(channel(key).slice(0, 2).toUpperCase(), x, y, size * 0.38, 640, "white");
    }
    context.restore();
  }

  return { canvas, context, color, ink, accent, rect, text, airtime, pill, star, avatar };
}
