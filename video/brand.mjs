import { mkdir, readFile, writeFile } from 'node:fs/promises'

export async function renderBrand(context, end = false) {
  const dir = 'video/frames/' + (end ? 'outro' : 'intro')
  const font = await readFile('public/visuals/Fraunces-Variable.ttf')
  await mkdir(dir, { recursive: true })
  const page = await context.newPage()
  try {
    await page.evaluate(async ({ end, font }) => {
      const face = new FontFace('Fraunces', 'url(data:font/ttf;base64,' + font + ')', { weight: '100 900' })
      document.fonts.add(await face.load())
      const paper = document.createElement('canvas')
      paper.width = 1920
      paper.height = 1080
      const p = paper.getContext('2d')
      const wash = p.createLinearGradient(0, 1080, 1920, 0)
      wash.addColorStop(0, '#F8F1DD')
      wash.addColorStop(.44, '#FBFAF3')
      wash.addColorStop(.65, '#FBFAF3')
      wash.addColorStop(1, '#E4F0E4')
      p.fillStyle = wash
      p.fillRect(0, 0, 1920, 1080)
      const sheet = p.getImageData(0, 0, 1920, 1080)
      let seed = 28
      for (let i = 0; i < sheet.data.length; i += 4) {
        seed = (1664525 * seed + 1013904223) >>> 0
        const n = (seed >>> 29) - 3
        for (let j = 0; j < 3; j++) sheet.data[i + j] += n
      }
      p.putImageData(sheet, 0, 0)
      const canvas = paper.cloneNode()
      const c = canvas.getContext('2d', { alpha: false })
      const green = '#164B3B', amber = '#C37925'
      const serif = '"Noto Serif SC", SimSun, serif'
      const sans = '"Noto Sans SC", "Microsoft YaHei", sans-serif'
      const ease = (time, start, length) => {
        const v = Math.min(1, Math.max(0, (time - start) / length))
        return v * v * (3 - 2 * v)
      }
      function dot(x, y, radius, color) {
        c.beginPath()
        c.arc(x, y, radius, 0, Math.PI * 2)
        c.fillStyle = color
        c.fill()
      }
      // The travelling node follows the exact cubic of the website's 32-unit mark.
      function mark(t) {
        const u = ease(t, .18, .91)
        const settle = ease(t, .85, .81)
        const scale = 18 - 11 * settle
        c.save()
        c.translate(960, 540 - (end ? 268 : 199) * settle)
        c.scale(scale, scale)
        c.translate(-16, -16.5)
        const ax = 6 + 6*u, ay = 26 - 14*u
        const bx = 12 + 6*u, by = 12 + 12*u
        const dx = ax + (bx - ax)*u, dy = ay + (by - ay)*u
        const ex = bx + (18 + 8*u - bx)*u, ey = by + (24 - 17*u - by)*u
        const x = dx + (ex - dx)*u, y = dy + (ey - dy)*u
        c.lineWidth = 3
        c.lineCap = 'round'
        c.strokeStyle = green
        c.beginPath()
        c.moveTo(6, 26)
        c.bezierCurveTo(ax, ay, dx, dy, x, y)
        if (u) c.stroke()
        dot(6, 26, 3.4 * ease(t, 0, .32), green)
        dot(x, y, (2.1 + 1.3 * ease(t, .91, .2)) * ease(t, .24, .17), amber)
        c.restore()
      }
      function line(text, font, tracking, color, x, y, progress) {
        if (!progress) return
        c.save()
        c.font = font
        c.letterSpacing = tracking + 'px'
        c.fillStyle = color
        c.textAlign = 'center'
        c.textBaseline = 'alphabetic'
        c.globalAlpha = progress
        c.fillText(text, x + tracking/2, y + 47 * (1 - progress))
        c.restore()
      }
      window.brandFrame = frame => {
        const t = frame / 30 - (end ? 0 : .6)
        c.drawImage(paper, 0, 0)
        mark(t)
        const baseline = end ? 565 : 634
        line('见途', '600 162px ' + serif, 6, '#12503A', 773, baseline, ease(t, 1.49, .56))
        line('Jiantu', '450 140px Fraunces', -3, green, 1152, baseline, ease(t, 1.59, .57))
        line(end ? '让每一步都可感知' : 'AI 无障碍出行助手', '500 54px ' + sans, 7,
          '#344F43', 960, baseline + 140, ease(t, 1.86, .59))
        if (end) {
          line('菁核团队 · 三江学院', '400 38px ' + sans, 4,
            '#50655A', 960, 877, ease(t, 2.14, .6))
          c.globalAlpha = ease(frame, 131, 18)
          c.fillStyle = '#0B3826'
          c.fillRect(0, 0, 1920, 1080)
          c.globalAlpha = 1
        }
        return canvas.toDataURL('image/jpeg', .97).split(',')[1]
      }
    }, { end, font: font.toString('base64') })
    let jpg
    for (let i = 0; i < (end ? 150 : 120); i++) {
      const hold = end ? i > 83 && i <= 131 : (i > 0 && i <= 18) || i > 92
      if (!hold) jpg = Buffer.from(await page.evaluate(i => window.brandFrame(i), i), 'base64')
      await writeFile(dir + '/' + String(i).padStart(6, '0') + '.jpg', jpg)
    }
  } finally {
    await page.close()
  }
}
