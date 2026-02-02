import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { Eye, EyeOff, Loader2 } from 'lucide-react'

import { useAuth } from '../stores/authStore'
import styles from './Register.module.scss'

interface RegisterForm {
  username: string
  email: string
  password: string
  confirmPassword: string
}

export function Register() {
  const { register: registerUser } = useAuth()
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>()

  const password = watch('password')

  const onSubmit = async (data: RegisterForm) => {
    setError(null)
    try {
      await registerUser(data.username, data.email, data.password)
    } catch (err: any) {
      setError(err.response?.data?.message || 'Registration failed')
    }
  }

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <div>
          <h1 className={styles.brand}>Personal CDN</h1>
          <h2 className={styles.title}>Create your account</h2>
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
                {...register('username', {
                  required: 'Username is required',
                  minLength: { value: 3, message: 'Username must be at least 3 characters' },
                  maxLength: { value: 30, message: 'Username must be at most 30 characters' },
                })}
                className={styles.input}
              />
              {errors.username && (
                <p className={styles.fieldError}>{errors.username.message}</p>
              )}
            </div>

            <div className={styles.field}>
              <label htmlFor="email" className={styles.label}>Email</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                {...register('email', {
                  required: 'Email is required',
                  pattern: {
                    value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                    message: 'Invalid email address',
                  },
                })}
                className={styles.input}
              />
              {errors.email && (
                <p className={styles.fieldError}>{errors.email.message}</p>
              )}
            </div>

            <div className={styles.field}>
              <label htmlFor="password" className={styles.label}>Password</label>
              <div className={styles.passwordWrapper}>
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  {...register('password', {
                    required: 'Password is required',
                    minLength: { value: 8, message: 'Password must be at least 8 characters' },
                  })}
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

            <div className={styles.field}>
              <label htmlFor="confirmPassword" className={styles.label}>Confirm Password</label>
              <input
                id="confirmPassword"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                {...register('confirmPassword', {
                  required: 'Please confirm your password',
                  validate: (value) => value === password || 'Passwords do not match',
                })}
                className={styles.input}
              />
              {errors.confirmPassword && (
                <p className={styles.fieldError}>{errors.confirmPassword.message}</p>
              )}
            </div>
          </div>

          <button type="submit" disabled={isSubmitting} className={styles.submitBtn}>
            {isSubmitting ? (
              <Loader2 className={`${styles.spinner} animate-spin`} />
            ) : (
              'Create account'
            )}
          </button>

          <p className={styles.footer}>
            Already have an account?{' '}
            <Link to="/login" className={styles.link}>Sign in</Link>
          </p>
        </form>
      </div>
    </div>
  )
}
