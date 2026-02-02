import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { Plus, FolderOpen, ExternalLink, Loader2, X } from 'lucide-react'

import api from '../api/client'
import type { ProjectWithStats, CreateProjectRequest } from '../types'
import styles from './Projects.module.scss'

const formatBytes = (bytes: number) => {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}

export function Projects() {
  const [showCreateModal, setShowCreateModal] = useState(false)
  const queryClient = useQueryClient()

  const { data: projects, isLoading } = useQuery<ProjectWithStats[]>({
    queryKey: ['projects'],
    queryFn: async () => (await api.get('/api/projects')).data,
  })

  const createMutation = useMutation({
    mutationFn: async (data: CreateProjectRequest) => (await api.post('/api/projects', data)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] })
      setShowCreateModal(false)
    },
  })

  if (isLoading) {
    return (
      <div className={styles.loading}>
        <Loader2 className={`${styles.loadingIcon} animate-spin`} />
      </div>
    )
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.heading}>Projects</h1>
        <button onClick={() => setShowCreateModal(true)} className={styles.primaryBtn}>
          <Plus className={styles.btnIcon} />
          New Project
        </button>
      </div>

      {!projects || projects.length === 0 ? (
        <div className={styles.emptyState}>
          <FolderOpen className={styles.emptyIcon} />
          <h3 className={styles.emptyTitle}>No projects yet</h3>
          <p className={styles.emptyText}>Create your first project to start uploading files.</p>
          <button onClick={() => setShowCreateModal(true)} className={styles.primaryBtn}>
            <Plus className={styles.btnIcon} />
            Create Project
          </button>
        </div>
      ) : (
        <div className={styles.grid}>
          {projects.map((project) => (
            <Link key={project.id} to={`/projects/${project.id}`} className={styles.projectCard}>
              <div className={styles.cardTop}>
                <div className={styles.cardIconWrapper}>
                  <FolderOpen className={styles.cardIcon} />
                </div>
                <ExternalLink className={styles.externalIcon} />
              </div>

              <h3 className={styles.cardName}>{project.name}</h3>
              <p className={styles.cardEndpoint}>/cdn/{project.endpoint}/</p>
              {project.description && (
                <p className={`${styles.cardDescription} line-clamp-2`}>{project.description}</p>
              )}

              <div className={styles.cardFooter}>
                <span>{project.file_count} file{project.file_count !== 1 ? 's' : ''}</span>
                <span>{formatBytes(project.total_size)}</span>
              </div>
            </Link>
          ))}
        </div>
      )}

      {showCreateModal && (
        <CreateProjectModal
          onClose={() => setShowCreateModal(false)}
          onSubmit={(data) => createMutation.mutate(data)}
          isSubmitting={createMutation.isPending}
          error={createMutation.error}
        />
      )}
    </div>
  )
}

function CreateProjectModal({
  onClose,
  onSubmit,
  isSubmitting,
  error,
}: {
  onClose: () => void
  onSubmit: (data: CreateProjectRequest) => void
  isSubmitting: boolean
  error: Error | null
}) {
  const { register, handleSubmit, setValue, formState: { errors } } = useForm<CreateProjectRequest>()

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setValue('name', e.target.value)
    const slug = e.target.value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 50)
    setValue('endpoint', slug)
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const apiError = (error as any)?.response?.data?.message

  return (
    <div className={styles.modalOverlay}>
      <div className={styles.modal}>
        <div className={styles.modalHeader}>
          <h2 className={styles.modalTitle}>Create New Project</h2>
          <button onClick={onClose} className={styles.closeBtn}>
            <X className={styles.closeIcon} />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className={styles.form}>
          {apiError && <div className={styles.formError}>{apiError}</div>}

          <div className={styles.field}>
            <label className={styles.label}>Project Name</label>
            <input
              type="text"
              {...register('name', { required: 'Name is required' })}
              onChange={handleNameChange}
              className={styles.input}
              placeholder="My Blog Assets"
            />
            {errors.name && <p className={styles.fieldError}>{errors.name.message}</p>}
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Endpoint</label>
            <div className={styles.endpointField}>
              <span className={styles.endpointPrefix}>/cdn/</span>
              <input
                type="text"
                {...register('endpoint', {
                  required: 'Endpoint is required',
                  pattern: {
                    value: /^[a-z0-9][a-z0-9-]*[a-z0-9]$|^[a-z0-9]{2,}$/,
                    message: 'Lowercase letters, numbers, hyphens. 2-50 chars.',
                  },
                  minLength: { value: 2, message: 'At least 2 characters' },
                  maxLength: { value: 50, message: 'At most 50 characters' },
                })}
                className={styles.endpointInput}
                placeholder="my-blog-assets"
              />
              <span className={styles.endpointSuffix}>/</span>
            </div>
            {errors.endpoint && <p className={styles.fieldError}>{errors.endpoint.message}</p>}
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Description (optional)</label>
            <input
              type="text"
              {...register('description')}
              className={styles.input}
              placeholder="Images and files for my blog"
            />
          </div>

          <div className={styles.modalFooter}>
            <button type="button" onClick={onClose} className={styles.cancelBtn}>Cancel</button>
            <button type="submit" disabled={isSubmitting} className={styles.submitBtn}>
              {isSubmitting && <Loader2 className={`${styles.submitIcon} animate-spin`} />}
              Create
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
