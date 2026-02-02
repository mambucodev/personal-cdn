import { useQuery } from '@tanstack/react-query'
import { HardDrive, FolderOpen, FileImage, Loader2 } from 'lucide-react'
import { Link } from 'react-router-dom'

import api from '../api/client'
import type { ProjectWithStats, StorageStats } from '../types'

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
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary-600" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Projects Card */}
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-primary-100 rounded-lg">
              <FolderOpen className="w-6 h-6 text-primary-600" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Total Projects</p>
              <p className="text-2xl font-bold text-gray-900">{totalProjects}</p>
            </div>
          </div>
        </div>

        {/* Files Card */}
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-green-100 rounded-lg">
              <FileImage className="w-6 h-6 text-green-600" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Total Files</p>
              <p className="text-2xl font-bold text-gray-900">{totalFiles}</p>
            </div>
          </div>
        </div>

        {/* Storage Card */}
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-purple-100 rounded-lg">
              <HardDrive className="w-6 h-6 text-purple-600" />
            </div>
            <div className="flex-1">
              <p className="text-sm text-gray-500">Storage Used</p>
              <p className="text-2xl font-bold text-gray-900">
                {formatBytes(storage?.used_bytes ?? 0)}
              </p>
              <div className="mt-2">
                <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-purple-600 rounded-full transition-all"
                    style={{ width: `${storage?.usage_percent ?? 0}%` }}
                  />
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  {formatBytes(storage?.used_bytes ?? 0)} / {formatBytes(storage?.total_bytes ?? 0)}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Projects */}
      {projects && projects.length > 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">Recent Projects</h2>
            <Link to="/projects" className="text-sm text-primary-600 hover:text-primary-500">
              View all
            </Link>
          </div>
          <div className="space-y-3">
            {projects.slice(0, 5).map((project) => (
              <Link
                key={project.id}
                to={`/projects/${project.id}`}
                className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <FolderOpen className="w-5 h-5 text-primary-500" />
                  <div>
                    <p className="font-medium text-gray-900">{project.name}</p>
                    <p className="text-sm text-gray-500">/{project.endpoint}/</p>
                  </div>
                </div>
                <div className="text-sm text-gray-500">
                  {project.file_count} file{project.file_count !== 1 ? 's' : ''}
                </div>
              </Link>
            ))}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Quick Start</h2>
          <div className="prose prose-sm text-gray-600">
            <p>Welcome to your Personal CDN! Here's how to get started:</p>
            <ol className="mt-2 space-y-2">
              <li>Create a new project with a unique endpoint (e.g., "my-images")</li>
              <li>Upload files to your project</li>
              <li>Access files at <code>/cdn/your-endpoint/filename.ext</code></li>
            </ol>
          </div>
          <Link
            to="/projects"
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
          >
            <FolderOpen className="w-4 h-4" />
            Go to Projects
          </Link>
        </div>
      )}
    </div>
  )
}
