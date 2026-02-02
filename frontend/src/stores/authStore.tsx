import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import type { User } from '../types'
import { api, setAuthToken, clearAuthToken } from '../api/client'

interface AuthContextType {
  user: User | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (username: string, password: string) => Promise<void>
  register: (username: string, email: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | null>(null)

const TOKEN_KEY = 'cdn_access_token'
const REFRESH_TOKEN_KEY = 'cdn_refresh_token'

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  // Initialize auth state from stored token
  useEffect(() => {
    const initAuth = async () => {
      const token = localStorage.getItem(TOKEN_KEY)
      if (token) {
        setAuthToken(token)
        try {
          const response = await api.get('/api/user/me')
          setUser(response.data)
        } catch {
          // Token invalid, clear it
          localStorage.removeItem(TOKEN_KEY)
          localStorage.removeItem(REFRESH_TOKEN_KEY)
          clearAuthToken()
        }
      }
      setIsLoading(false)
    }

    initAuth()
  }, [])

  const login = useCallback(async (username: string, password: string) => {
    const response = await api.post('/api/auth/login', { username, password })
    const { user, access_token, refresh_token } = response.data

    localStorage.setItem(TOKEN_KEY, access_token)
    localStorage.setItem(REFRESH_TOKEN_KEY, refresh_token)
    setAuthToken(access_token)
    setUser(user)
  }, [])

  const register = useCallback(async (username: string, email: string, password: string) => {
    const response = await api.post('/api/auth/register', { username, email, password })
    const { user, access_token, refresh_token } = response.data

    localStorage.setItem(TOKEN_KEY, access_token)
    localStorage.setItem(REFRESH_TOKEN_KEY, refresh_token)
    setAuthToken(access_token)
    setUser(user)
  }, [])

  const logout = useCallback(async () => {
    const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY)
    if (refreshToken) {
      try {
        await api.post('/api/auth/logout', { refresh_token: refreshToken })
      } catch {
        // Ignore logout errors
      }
    }

    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(REFRESH_TOKEN_KEY)
    clearAuthToken()
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
