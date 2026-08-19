"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { User, Building, Timer } from "lucide-react"
import {
  calculateTicketDuration,
  formatTicketDuration,
  getTicketDurationBadgeClasses,
  getTicketDurationTypeBadgeClasses,
  getTicketDurationTypeLabel,
} from "@/lib/ticket-time-utils"
import { getSchedulePriorityColor as getPriorityColor } from "@/lib/constants/status-colors"
import type { Ticket } from "@/types/ticket"
import { formatDateTime } from "@/lib/date-utils"

interface TicketBasicInfoCardProps {
  isEditing: boolean
  formData: any
  handleFormChange: (field: string, value: any) => void
  ticket: Ticket
  statusInfo: any
  formatStatus: (status: string) => string
  formatPriority: (priority: string) => string
}

export function TicketBasicInfoCard({
  isEditing,
  formData,
  handleFormChange,
  ticket,
  statusInfo,
  formatStatus,
  formatPriority,
}: TicketBasicInfoCardProps) {
  return (
              <Card 
                className="shadow-sm glass-card"
              >
                <CardHeader className="pb-4">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <User className="h-5 w-5 text-primary" />
                    Basic Information
                  </CardTitle>
                  <CardDescription>
                    Core ticket details and specifications
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="space-y-6">
                    <div className="space-y-3">
                      <Label className="text-sm font-medium">Subject</Label>
                      {isEditing ? (
                        <Input
                          value={formData.subject}
                          onChange={(e) => handleFormChange("subject", e.target.value)}
                          placeholder="Enter ticket subject"
                          className="h-10"
                        />
                      ) : (
                        <div className="p-3 bg-muted/50 rounded-md border">
                          <p className="text-sm font-medium break-words whitespace-pre-wrap">{ticket.subject}</p>
                        </div>
                      )}
                    </div>

                    <div className="space-y-3">
                      <Label className="text-sm font-medium">Description</Label>
                      {isEditing ? (
                        <Textarea
                          value={formData.description}
                          onChange={(e) => handleFormChange("description", e.target.value)}
                          placeholder="Enter ticket description"
                          rows={4}
                          className="resize-none"
                        />
                      ) : (
                        <div className="p-3 bg-muted/50 rounded-md border min-h-[100px]">
                          <p className="text-sm whitespace-pre-wrap leading-relaxed">{ticket.description}</p>
                        </div>
                      )}
                    </div>

                    <div className="grid gap-6 md:grid-cols-2">
                      <div className="space-y-3">
                        <Label className="text-sm font-medium">Priority</Label>
                        {isEditing ? (
                          <Select value={formData.priority} onValueChange={(value) => handleFormChange("priority", value)}>
                            <SelectTrigger className="h-10">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="low">Low</SelectItem>
                              <SelectItem value="medium">Medium</SelectItem>
                              <SelectItem value="high">High</SelectItem>
                              <SelectItem value="critical">Critical</SelectItem>
                            </SelectContent>
                          </Select>
                        ) : (
                          <div className="flex items-center gap-2">
                            <Badge variant={getPriorityColor(ticket.priority) as any} className="text-sm px-3 py-1">
                              {formatPriority(ticket.priority)}
                            </Badge>
                          </div>
                        )}
                      </div>

                      <div className="space-y-3">
                        <Label className="text-sm font-medium">Status</Label>
                        {isEditing ? (
                          <Select value={formData.status} onValueChange={(value) => handleFormChange("status", value)}>
                            <SelectTrigger className="h-10">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="open">Open</SelectItem>
                              <SelectItem value="in-progress">In Progress</SelectItem>
                              <SelectItem value="pending">Pending</SelectItem>
                              <SelectItem value="completed">Completed</SelectItem>
                              <SelectItem value="cancelled">Cancelled</SelectItem>
                            </SelectContent>
                          </Select>
                        ) : (
                          <div className="flex items-center gap-2">
                            <Badge variant={statusInfo.color as any} className="flex items-center gap-1 text-sm px-3 py-1">
                              {statusInfo.icon}
                              {formatStatus(ticket.status)}
                            </Badge>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Time Tracking Information */}
                    {(ticket.startTime || ticket.endTime || ticket.duration) && (
                      <div className="p-4 bg-teal-50 border border-teal-200 rounded-lg space-y-4">
                        <Label className="text-sm font-medium flex items-center gap-2 text-teal-900">
                          <Timer className="h-4 w-4" />
                          Time Tracking Information
                        </Label>
                        
                        <div className="grid gap-4 md:grid-cols-3">
                          {ticket.startTime && (
                            <div className="space-y-1">
                              <Label className="text-xs text-teal-700">Start Time</Label>
                              <div className="text-sm font-medium">{ticket.startTime}</div>
                            </div>
                          )}
                          
                          {ticket.endTime && (
                            <div className="space-y-1">
                              <Label className="text-xs text-teal-700">End Time</Label>
                              <div className="text-sm font-medium">{ticket.endTime}</div>
                            </div>
                          )}
                          
                          {(ticket.duration || (ticket.startTime && ticket.endTime)) && (
                            <div className="space-y-1">
                              <Label className="text-xs text-teal-700">Duration</Label>
                              <div className="flex items-center gap-2">
                                {(() => {
                                  const duration = ticket.duration || 
                                    (ticket.startTime && ticket.endTime ? 
                                      calculateTicketDuration(ticket.startTime, ticket.endTime) : null);
                                  if (duration) {
                                    return (
                                      <div className={`text-xs font-medium px-2 py-1 rounded-full ${getTicketDurationBadgeClasses(duration, ticket.durationType)}`}>
                                        {formatTicketDuration(duration)}
                                      </div>
                                    );
                                  }
                                  return null;
                                })()}
                              </div>
                            </div>
                          )}
                        </div>
                        
                        {ticket.durationType && (
                          <div className="space-y-1">
                            <Label className="text-xs text-teal-700">Work Type</Label>
                            <div className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${getTicketDurationTypeBadgeClasses(ticket.durationType)}`}>
                              {getTicketDurationTypeLabel(ticket.durationType)}
                            </div>
                          </div>
                        )}

                        {/* Work Remarks */}
                        {ticket.activityLog && ticket.activityLog.length > 0 && (
                          <div className="space-y-2">
                            <Label className="text-xs text-teal-700">Work Remarks</Label>
                            <div className="space-y-2 max-h-32 overflow-y-auto">
                              {ticket.activityLog
                                .filter(log => log.remarks && log.remarks.trim() !== '')
                                .slice(-3) // Show last 3 work-related remarks
                                .map((log, index) => (
                                <div key={index} className="p-2 bg-card rounded border text-xs">
                                  <div className="font-medium text-foreground">{log.action}</div>
                                  <div className="text-muted-foreground mt-1">{log.remarks}</div>
                                  {log.date && (
                                    <div className="text-gray-400 mt-1 text-xs">
                                      {formatDateTime(new Date(log.date))}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="grid gap-6 md:grid-cols-2">
                      <div className="space-y-3">
                        <Label className="text-sm font-medium flex items-center gap-2">
                          <Building className="h-4 w-4" />
                          Department
                        </Label>
                        {isEditing ? (
                          <Input
                            value={formData.department}
                            onChange={(e) => handleFormChange("department", e.target.value)}
                            placeholder="Enter department"
                            className="h-10"
                          />
                        ) : (
                          <div className="p-3 bg-muted/50 rounded-md border">
                            <p className="text-sm font-medium">{ticket.department}</p>
                          </div>
                        )}
                      </div>

                      <div className="space-y-3">
                        <Label className="text-sm font-medium flex items-center gap-2">
                          <Building className="h-4 w-4" />
                          Area
                        </Label>
                        {isEditing ? (
                          <Input
                            value={formData.area}
                            onChange={(e) => handleFormChange("area", e.target.value)}
                            placeholder="Enter area"
                            className="h-10"
                          />
                        ) : (
                          <div className="p-3 bg-muted/50 rounded-md border">
                            <p className="text-sm font-medium">{ticket.area}</p>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="grid gap-6 md:grid-cols-2">
                      <div className="space-y-3">
                        <Label className="text-sm font-medium flex items-center gap-2">
                          <User className="h-4 w-4" />
                          In Charge
                        </Label>
                        {isEditing ? (
                          <Input
                            value={formData.inCharge}
                            onChange={(e) => handleFormChange("inCharge", e.target.value)}
                            placeholder="Enter person in charge"
                            className="h-10"
                          />
                        ) : (
                          <div className="p-3 bg-muted/50 rounded-md border">
                            <p className="text-sm font-medium">{ticket.inCharge}</p>
                          </div>
                        )}
                      </div>

                      <div className="space-y-3">
                        <Label className="text-sm font-medium flex items-center gap-2">
                          <Building className="h-4 w-4" />
                          Linked Asset
                        </Label>
                        {isEditing ? (
                          <Input
                            value={formData.equipmentId}
                            onChange={(e) => handleFormChange("equipmentId", e.target.value)}
                            placeholder="Enter asset ID"
                            className="h-10"
                          />
                        ) : (
                          <div className="p-3 bg-muted/50 rounded-md border">
                            {ticket.asset ? (
                              <div className="space-y-2">
                                <p className="text-sm font-medium">{ticket.asset.name}</p>
                                <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                                  <span>Tag: {ticket.asset.assetTag}</span>
                                  <span>•</span>
                                  <span>Type: {ticket.asset.type}</span>
                                  <span>•</span>
                                  <span>Location: {ticket.asset.location}</span>
                                  <span>•</span>
                                  <span>Status: {ticket.asset.status}</span>
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  Department: {ticket.asset.department}
                                </div>
                              </div>
                            ) : ticket.equipmentId ? (
                              <div className="space-y-1">
                                <p className="text-sm font-medium">Asset details not available</p>
                              </div>
                            ) : (
                              <p className="text-sm text-muted-foreground">No asset linked</p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
  )
}
