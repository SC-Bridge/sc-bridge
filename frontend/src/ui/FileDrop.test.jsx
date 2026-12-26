import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import FileDrop from './FileDrop'

describe('FileDrop', () => {
  it('is a labelled file picker that passes the chosen file on', () => {
    const onFile = vi.fn()
    render(<FileDrop label="Character file (.chf)" accept=".chf" onFile={onFile} />)
    const input = screen.getByLabelText('Character file (.chf)')
    expect(input).toHaveAttribute('type', 'file')
    expect(input).toHaveAttribute('accept', '.chf')
    const file = new File(['x'], 'Vance.chf')
    fireEvent.change(input, { target: { files: [file] } })
    expect(onFile).toHaveBeenCalledWith(file)
  })

  it('passes a dropped file on', () => {
    const onFile = vi.fn()
    render(<FileDrop label="Export" onFile={onFile} />)
    const file = new File(['x'], 'export.json')
    fireEvent.drop(screen.getByTestId('file-drop'), { dataTransfer: { files: [file] } })
    expect(onFile).toHaveBeenCalledWith(file)
  })

  it('names the file already chosen', () => {
    render(<FileDrop label="Export" fileName="export.json" onFile={vi.fn()} />)
    expect(screen.getByText('export.json')).toBeInTheDocument()
    expect(screen.queryByText('or drop it here')).not.toBeInTheDocument()
  })
})
