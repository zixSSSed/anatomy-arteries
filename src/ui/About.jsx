import { X } from 'lucide-react'
import { set, useStore } from '../store.js'
import { Dialog, IconButton } from './bits.jsx'

const A = p => <a {...p} target="_blank" rel="noreferrer" />

export default function About() {
  const open = useStore(s => s.about), close = () => set({ about: false })
  return (
    <Dialog open={open} onClose={close} label="Об атласе" className="about">
      <header><h2>Об атласе</h2><IconButton icon={X} label="Закрыть" onClick={close} /></header>
      <p>Схемы повторяют пять учебных плакатов: 126, 129, 136, 290А и «Артерии нижней конечности». Номера у сосудов те же, что на плакатах.</p>
      <h3>Модель</h3>
      <p>Кости, мышцы, органы и артерии взяты из открытого атласа <A href="https://github.com/Z-Anatomy/Models-of-human-anatomy">Z-Anatomy</A> (<A href="https://creativecommons.org/licenses/by-sa/4.0/deed.ru">CC BY-SA 4.0</A>), основа которого BodyParts3D, © The Database Center for Life Science (<A href="https://creativecommons.org/licenses/by/4.0/deed.ru">CC BY 4.0</A>). Сетки упрощены и сглажены.</p>
      <p>Чего в атласе не было, достроено для сайта: верхняя щитовидная, язычная, артерии желудка, большого пальца кисти, ветви грудоакромиальной, глубокая артерия, огибающая подвздошную кость, расправленная брыжейка с петлями кишки. Их ход показан по учебным описаниям, без индивидуальных вариантов.</p>
      <h3>Плакаты</h3>
      <p>Фотографии учебных таблиц из кабинета анатомии. На плакате 129 подписи 9, 10 и 11 закрыты, их названия восстановлены по рисунку.</p>
      <h3>Лицензия</h3>
      <p>Модель и код сайта распространяются на условиях CC BY-SA 4.0. Атлас учебный: перед зачётом сверяйтесь со своим учебником.</p>
    </Dialog>
  )
}
