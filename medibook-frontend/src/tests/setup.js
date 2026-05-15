import '@testing-library/jest-dom'

// Mock localStorage
const localStorageMock = (() => {
    let store = {}
    return {
        getItem: (key) => store[key] ?? null,
        setItem: (key, value) => { store[key] = String(value) },
        removeItem: (key) => { delete store[key] },
        clear: () => { store = {} },
    }
})()
Object.defineProperty(window, 'localStorage', { value: localStorageMock })

// Suppress noisy React Router / console.error in tests
const originalError = console.error
beforeEach(() => {
    localStorage.clear()
    console.error = (...args) => {
        if (
            typeof args[0] === 'string' &&
            (args[0].includes('ReactDOMTestUtils.act') ||
                args[0].includes('Warning:') ||
                args[0].includes('React Router'))
        ) return
        originalError.call(console, ...args)
    }
})

afterEach(() => {
    console.error = originalError
})