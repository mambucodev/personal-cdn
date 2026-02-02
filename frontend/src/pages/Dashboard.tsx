import { useQuery } from '@tanstack/react-query'
import { HardDrive, FolderOpen, FileImage, Loader2 } from 'lucide-react'
import { Link } from 'react-router-dom'

import api from '../api/client'
import type { ProjectWithStats, StorageStats } from '../types'
import styles from './Dashboard.module.scss'

const formatBytes = (bytes: number) => {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}

export function Dashboard() {
  const { data: projects, isLoading: loadingProjects } = useQuery<ProjectWithStats[]>({
    queryKey: ['projects'],
    queryFn: async () => (await api.get('/api/projects')).data,
  })

  const { data: storage, isLoading: loadingStorage } = useQuery<StorageStats>({
    queryKey: ['storage'],
    queryFn: async () => (await api.get('/api/system/storage')).data,
  })

  const isLoading = loadingProjects || loadingStorage

  const totalFiles = projects?.reduce((sum, p) => sum + p.file_count, 0) ?? 0
  const totalProjects = projects?.length ?? 0

  if (isLoading) {
    return (
      <div className={styles.loading}>
        <Loader2 className={`${styles.loadingIcon} animate-spin`} />
      </div>
    )
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.heading}>Dashboard</h1>

      {/* Stats Grid */}
      <div className={styles.statsGrid}>
        {/* Projects Card */}
        <div className={styles.statCard}>
          <div className={styles.statContent}>
            <div className={`${styles.statIconWrapper} ${styles.primary}`}>
              <FolderOpen className={`${styles.statIcon} ${styles.primary}`} />
            </div>
            <div>
              <p className={styles.statLabel}>Total Projects</p>
              <p className={styles.statValue}>{totalProjects}</p>
            </div>
          </div>
        </div>

        {/* Files Card */}
        <div className={styles.statCard}>
          <div className={styles.statContent}>
            <div className={`${styles.statIconWrapper} ${styles.success}`}>
              <FileImage className={`${styles.statIcon} ${styles.success}`} />
            </div>
            <div>
              <p className={styles.statLabel}>Total Files</p>
              <p className={styles.statValue}>{totalFiles}</p>
            </div>
          </div>
        </div>

        {/* Storage Card */}
        <div className={styles.statCard}>
          <div className={styles.statContent}>
            <div className={`${styles.statIconWrapper} ${styles.purple}`}>
              <HardDrive className={`${styles.statIcon} ${styles.purple}`} />
            </div>
            <div className={styles.statInfo}>
              <p className={styles.statLabel}>Storage Used</p>
              <p className={styles.statValue}>
                {formatBytes(storage?.used_bytes ?? 0)}
              </p>
              <div className={styles.storageBar}>
                <div className={styles.barTrack}>
                  <div
                    className={styles.barFill}
                    style={{ width: `${storage?.usage_percent ?? 0}%` }}
                  />
                </div>
                <p className={styles.storageDetail}>
                  {formatBytes(storage?.used_bytes ?? 0)} / {formatBytes(storage?.total_bytes ?? 0)}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Projects */}
      {projects && projects.length > 0 ? (
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Recent Projects</h2>
            <Link to="/projects" className={styles.viewAll}>View all</Link>
          </div>
          <div className={styles.projectList}>
            {projects.slice(0, 5).map((project) => (
              <Link
                key={project.id}
                to={`/projects/${project.id}`}
                className={styles.projectLink}
              >
                <div className={styles.projectInfo}>
                  <FolderOpen className={styles.projectIcon} />
                  <div>
                    <p className={styles.projectName}>{project.name}</p>
                    <p className={styles.projectEndpoint}>/{project.endpoint}/</p>
                  </div>
                </div>
                <div className={styles.projectFiles}>
                  {project.file_count} file{project.file_count !== 1 ? 's' : ''}
                </div>
              </Link>
            ))}
          </div>
        </div>
      ) : (
        <div className={styles.card}>
          <h2 className={styles.cardTitle} style={{ marginBottom: '1rem' }}>Quick Start</h2>
          <div className={styles.quickStartText}>
            <p>Welcome to your Personal CDN! Here's how to get started:</p>
            <ol className={styles.quickStartList}>
              <li>Create a new project with a unique endpoint (e.g., "my-images")</li>
              <li>Upload files to your project</li>
              <li>Access files at <code>/cdn/your-endpoint/filename.ext</code></li>
            </ol>
          </div>
          <Link to="/projects" className={styles.goBtn}>
            <FolderOpen className={styles.goBtnIcon} />
            Go to Projects
          </Link>
        </div>
      )}
    </div>
  )
}
