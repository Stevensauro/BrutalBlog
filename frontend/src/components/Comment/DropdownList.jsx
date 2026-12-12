import { useImperativeHandle, useState } from 'react'

import "./DropdownList.css"

export default function DropdownList({ items, command, ref }){
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [previousItems, setPreviousItems] = useState(items)

  // Reset keyboard selection as soon as Tiptap supplies a different result list.
  if (items !== previousItems) {
    setPreviousItems(items)
    setSelectedIndex(0)
  }

  const selectItem = index => {
    const item = items[index]

    if (item) {
      command(item)
    }
  }

  const upHandler = () => {
    setSelectedIndex((selectedIndex + items.length - 1) % items.length)
  }

  const downHandler = () => {
    setSelectedIndex((selectedIndex + 1) % items.length)
  }

  const enterHandler = () => {
    selectItem(selectedIndex)
  }

  useImperativeHandle(ref, () => ({
    onKeyDown: ({ event }) => {
      if (event.key === 'ArrowUp') {
        upHandler()
        return true
      }

      if (event.key === 'ArrowDown') {
        downHandler()
        return true
      }

      if (event.key === 'Enter') {
        enterHandler()
        return true
      }

      return false
    },
  }))

  return (
    <div className="dropdown-menu">
      {items.length === 0 && <div className='p-1 italic'>No user found</div>}
      {items.map((item, index) => (
        <button
          className={index === selectedIndex ? 'is-selected' : ''}
          key={item.id}
          onMouseDown={event => event.preventDefault()}
          onClick={() => selectItem(index)}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}
