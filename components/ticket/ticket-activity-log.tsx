"use client"

import type { Dispatch, SetStateAction } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Activity, User, MessageSquare, Clock } from "lucide-react"
import type { Ticket } from "@/types/ticket"

interface TicketActivityLogProps {
  ticket: Ticket
  newActivityRemark: string
  setNewActivityRemark: Dispatch<SetStateAction<string>>
  handleAddActivity: () => Promise<void>
  isAddingActivity: boolean
  formatDate: (dateString: string) => string
}

export function TicketActivityLog({
  ticket,
  newActivityRemark,
  setNewActivityRemark,
  handleAddActivity,
  isAddingActivity,
  formatDate,
}: TicketActivityLogProps) {
  return (
            <Card className="shadow-sm">
              <CardHeader className="pb-4">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Activity className="h-5 w-5 text-primary" />
                  Activity Log
                </CardTitle>
                <CardDescription>
                  Track all activities and updates for this ticket
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Add new activity */}
                <div className="p-4 bg-muted/30 rounded-lg border">
                  <div className="flex gap-3">
                    <Input
                      placeholder="Add a remark..."
                      value={newActivityRemark}
                      onChange={(e) => setNewActivityRemark(e.target.value)}
                      onKeyPress={(e) => e.key === 'Enter' && handleAddActivity()}
                      className="flex-1 h-10"
                    />
                    <Button 
                      onClick={handleAddActivity} 
                      disabled={isAddingActivity || !newActivityRemark.trim()}
                      className="flex items-center gap-2"
                    >
                      <MessageSquare className="h-4 w-4" />
                      Add Remark
                    </Button>
                  </div>
                </div>

                {/* Activity log entries */}
                <div className="space-y-4">
                  {ticket.activityLog && ticket.activityLog.length > 0 ? (
                    <div className="relative">
                      {/* Timeline line */}
                      <div className="absolute left-6 top-0 bottom-0 w-0.5 bg-border"></div>
                      
                      {ticket.activityLog.map((activity, index) => (
                        <div key={index} className="relative flex gap-4 pb-6 last:pb-0">
                          {/* Timeline dot */}
                          <div className="flex-shrink-0 relative z-10">
                            <div className="w-3 h-3 bg-primary rounded-full border-2 border-background shadow-sm"></div>
                          </div>
                          
                          {/* Activity content */}
                          <div className="flex-1 min-w-0">
                            <div className="p-4 bg-card border rounded-lg shadow-sm hover:shadow-md transition-shadow">
                              <div className="flex items-start justify-between mb-3">
                                <div className="flex items-center gap-2">
                                  <User className="h-4 w-4 text-muted-foreground" />
                                  <span className="font-medium text-sm">{activity.loggedBy}</span>
                                  <Badge variant="outline" className="text-xs">
                                    {activity.action}
                                  </Badge>
                                </div>
                                <span className="text-xs text-muted-foreground">
                                  {formatDate(activity.date)}
                                </span>
                              </div>
                              
                              <p className="text-sm leading-relaxed mb-2">{activity.remarks}</p>
                              
                              {activity.duration && (
                                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                  <Clock className="h-3 w-3" />
                                  <span>Duration: {activity.duration} minutes</span>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-12 text-muted-foreground">
                      <Activity className="h-16 w-16 mx-auto mb-4 opacity-30" />
                      <h3 className="text-lg font-medium mb-2">No activity yet</h3>
                      <p className="text-sm">Activity log entries will appear here as the ticket progresses.</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
  )
}
