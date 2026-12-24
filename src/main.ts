const canvas = document.querySelector<HTMLCanvasElement>("#scene")!;
const ctx = canvas.getContext("2d")!;
canvas.width = 480;
canvas.height = 270;
ctx.fillStyle = "#d9a35b";
ctx.fillRect(0, 0, canvas.width, canvas.height);
