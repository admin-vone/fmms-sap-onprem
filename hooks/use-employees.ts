import { useState, useEffect } from 'react'
import type { Employee } from '@/types/employee'
import { fetchAllListPages } from '@/lib/fetch-all-pages'

interface EmployeesResponse {
  success: boolean
  data: {
    employees: Employee[]
    pagination?: {
      currentPage: number
      totalPages: number
      totalCount: number
      hasNext: boolean
      hasPrevious: boolean
    }
  }
  message: string
  error?: string
}

interface UseEmployeesOptions {
  department?: string
  status?: string
  role?: string
  limit?: number
  page?: number
  fetchAll?: boolean // New option to fetch all data for dropdowns
}

export function useEmployees(options: UseEmployeesOptions = {}) {
  const [data, setData] = useState<EmployeesResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const fetchEmployees = async () => {
      try {
        setIsLoading(true)
        setError(null)
        
        // Build query parameters
        const searchParams = new URLSearchParams()
        if (options.department) searchParams.append('department', options.department)
        if (options.status) searchParams.append('status', options.status)
        if (options.role) searchParams.append('role', options.role)
        
        if (!options.fetchAll) {
          if (options.limit) searchParams.append('limit', options.limit.toString())
          if (options.page) searchParams.append('page', options.page.toString())
        }

        const token = localStorage.getItem('auth-token')
        const init: RequestInit = {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            ...(token && { 'Authorization': `Bearer ${token}` }),
          },
        }

        // Dropdowns need every employee; list endpoints cap page size, so walk the pages.
        if (options.fetchAll) {
          setData(await fetchAllListPages('/api/employees', searchParams, 'employees', init))
          return
        }

        const queryString = searchParams.toString()
        const response = await fetch(`/api/employees${queryString ? `?${queryString}` : ''}`, init)

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`)
        }

        const result = await response.json()
        setData(result)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch employees')
        console.error('Error fetching employees:', err)
      } finally {
        setIsLoading(false)
      }
    }

    fetchEmployees()
  }, [options.department, options.status, options.role, options.limit, options.page, options.fetchAll])

  return { data, isLoading, error }
}
