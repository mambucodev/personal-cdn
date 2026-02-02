import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { Eye, EyeOff, Loader2 } from 'lucide-react'

import { useAuth } from '../stores/authStore'
import styles from './Login.module.scss'

interface LoginForm {
  username: string
  password: string
}

export function Login() {
  const { login } = useAuth()
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>()

  const onSubmit = async (data: LoginForm) => {
    setError(null)
    try {
      await login(data.username, data.password)
    } catch (err: any) {
      setError(err.response?.data?.message || 'Login failed')
    }
  }

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <div>
          <h1 className={styles.brand}>Personal CDN</h1>
          <h2 className={styles.title}>Sign in to your account</h2>
        </div>

        <form className={styles.form} onSubmit={handleSubmit(onSubmit)}>
          {error && <div className={styles.error}>{error}</div>}

          <div className={styles.fields}>
            <div className={styles.field}>
              <label htmlFor="username" className={styles.label}>Username</label>
              <input
                id="username"
                type="text"
                autoComplete="username"
                {...register('username', { required: 'Username is required' })}
                className={styles.input}
              />
              {errors.username && (
                <p className={styles.fieldError}>{errors.username.message}</p>
              )}
            </div>

            <div className={styles.field}>
              <label htmlFor="password" className={styles.label}>Password</label>
              <div className={styles.passwordWrapper}>
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  {...register('password', { required: 'Password is required' })}
                  className={styles.passwordInput}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className={styles.togglePassword}
                >
                  {showPassword ? (
                    <EyeOff className={styles.toggleIcon} />
                  ) : (
                    <Eye className={styles.toggleIcon} />
                  )}
                </button>
              </div>
              {errors.password && (
                <p className={styles.fieldError}>{errors.password.message}</p>
              )}
            </div>
          </div>

          <button type="submit" disabled={isSubmitting} className={styles.submitBtn}>
            {isSubmitting ? (
              <Loader2 className={`${styles.spinner} animate-spin`} />
            ) : (
              'Sign in'
            )}
          </button>

          <p className={styles.footer}>
            Don't have an account?{' '}
            <Link to="/register" className={styles.link}>Register</Link>
          </p>
        </form>
      </div>
    </div>
  )
}
