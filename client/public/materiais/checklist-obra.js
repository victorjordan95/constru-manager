const boxes = [...document.querySelectorAll('.check-item input')]
const chapters = [...document.querySelectorAll('.chapter')]
const storageKey = 'cantrus-checklist-v2'
const storageStatus = document.querySelector('#storage-status')
let storageAvailable = true

try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '{}')
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
    boxes.forEach(box => { box.checked = saved[box.id] === true })
  }
} catch { storageAvailable = false }

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(boxes.map(box => [box.id, box.checked]))))
    storageAvailable = true
  } catch { storageAvailable = false }
}

function update() {
  const checked = boxes.filter(box => box.checked).length
  document.querySelector('#progress').value = checked
  document.querySelector('#progress-text').textContent = `${checked} de ${boxes.length} pontos conferidos`
  chapters.forEach(chapter => {
    chapter.querySelector('.chapter-count').textContent = `${chapter.querySelectorAll('input:checked').length} de 4 conferidos`
  })
  const remaining = boxes.filter(box => !box.checked).sort((a, b) => Number(a.dataset.priority ?? 2) - Number(b.dataset.priority ?? 2)).slice(0, 3)
  const list = document.querySelector('#prioridades')
  list.replaceChildren()
  remaining.forEach(box => {
    const item = document.createElement('li')
    const link = document.createElement('a')
    link.href = `#${box.id}`
    link.textContent = box.dataset.action
    link.addEventListener('click', () => { box.closest('details').open = true })
    item.append(link)
    list.append(item)
  })
  if (remaining.length === 0) {
    const item = document.createElement('li')
    item.textContent = 'Você conferiu todos os pontos. Revise as evidências com os responsáveis e repita a conferência quando o escopo, as datas ou os valores mudarem.'
    list.append(item)
  }
  storageStatus.textContent = storageAvailable
    ? 'Marcações salvas somente neste navegador. Para outra obra, use “Limpar marcações”.'
    : 'O navegador não permitiu salvar as marcações. Elas valem nesta página; imprima antes de sair.'
}
boxes.forEach(box => box.addEventListener('change', () => { save(); update() }))
document.querySelector('#limpar').addEventListener('click', () => {
  boxes.forEach(box => { box.checked = false })
  save()
  update()
})
const expandButton = document.querySelector('#expandir')
function updateExpandLabel() {
  expandButton.textContent = chapters.every(chapter => chapter.open) ? 'Recolher todos os temas' : 'Abrir todos os temas'
}
expandButton.addEventListener('click', () => {
  const open = !chapters.every(chapter => chapter.open)
  chapters.forEach(chapter => { chapter.open = open })
  updateExpandLabel()
})
chapters.forEach(chapter => chapter.addEventListener('toggle', updateExpandLabel))
let openBeforePrint
window.addEventListener('beforeprint', () => {
  if (!openBeforePrint) openBeforePrint = chapters.map(chapter => chapter.open)
  chapters.forEach(chapter => { chapter.open = true })
})
window.addEventListener('afterprint', () => {
  if (openBeforePrint) chapters.forEach((chapter, i) => { chapter.open = openBeforePrint[i] })
  openBeforePrint = undefined
})
document.querySelector('#imprimir').addEventListener('click', () => window.print())
document.querySelector('#copiar').addEventListener('click', async () => {
  const text = document.querySelector('#mensagem')
  const feedback = document.querySelector('#copy-feedback')
  try {
    await navigator.clipboard.writeText(text.value)
    feedback.textContent = 'Roteiro copiado. Adapte os campos antes de enviar.'
  } catch {
    text.focus()
    text.select()
    feedback.textContent = 'Cópia automática indisponível. O texto está selecionado; use a opção Copiar do seu aparelho.'
  }
})
document.querySelectorAll('.js-only').forEach(element => { element.hidden = false })
save()
update()
updateExpandLabel()

