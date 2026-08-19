"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { Separator } from "@/components/ui/separator"
import { Building, FileText, MessageSquare, Clock, Calendar } from "lucide-react"
import { TicketImageUpload } from "@/components/ticket-image-upload"
import { TicketVideoUpload } from "@/components/ticket-video-upload"
import type { Ticket } from "@/types/ticket"

interface TicketAdditionalInfoCardProps {
  isEditing: boolean
  formData: any
  ticket: Ticket
  handleFormChange: (field: string, value: any) => void
  handleReportTypeChange: (type: any, checked: boolean) => void
  handleImagesChange: (newImages: string[]) => void
  handleImageFilesChange: (newFiles: File[]) => void
  handleVideosChange: (newVideos: string[]) => void
  handleVideoFilesChange: (newFiles: File[]) => void
  formatDate: (dateString: string) => string
}

export function TicketAdditionalInfoCard({
  isEditing,
  formData,
  ticket,
  handleFormChange,
  handleReportTypeChange,
  handleImagesChange,
  handleImageFilesChange,
  handleVideosChange,
  handleVideoFilesChange,
  formatDate,
}: TicketAdditionalInfoCardProps) {
  return (
              <Card 
                className="shadow-sm glass-card"
              >
                <CardHeader className="pb-4">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Building className="h-5 w-5 text-primary" />
                    Additional Information
                  </CardTitle>
                  <CardDescription>
                    Extended details and configuration options
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="space-y-3">
                    <Label className="text-sm font-medium flex items-center gap-2">
                      <FileText className="h-4 w-4" />
                      Report Type
                    </Label>
                    {isEditing ? (
                      <div className="grid gap-3 p-4 bg-muted/30 rounded-md border">
                        <div className="flex items-center space-x-3">
                          <Checkbox
                            id="service"
                            checked={formData.reportType.service}
                            onCheckedChange={(checked) => handleReportTypeChange("service", checked as boolean)}
                          />
                          <Label htmlFor="service" className="text-sm">Service</Label>
                        </div>
                        <div className="flex items-center space-x-3">
                          <Checkbox
                            id="maintenance"
                            checked={formData.reportType.maintenance}
                            onCheckedChange={(checked) => handleReportTypeChange("maintenance", checked as boolean)}
                          />
                          <Label htmlFor="maintenance" className="text-sm">Maintenance</Label>
                        </div>
                        <div className="flex items-center space-x-3">
                          <Checkbox
                            id="incident"
                            checked={formData.reportType.incident}
                            onCheckedChange={(checked) => handleReportTypeChange("incident", checked as boolean)}
                          />
                          <Label htmlFor="incident" className="text-sm">Incident</Label>
                        </div>
                        <div className="flex items-center space-x-3">
                          <Checkbox
                            id="breakdown"
                            checked={formData.reportType.breakdown}
                            onCheckedChange={(checked) => handleReportTypeChange("breakdown", checked as boolean)}
                          />
                          <Label htmlFor="breakdown" className="text-sm">Breakdown</Label>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {Object.entries(ticket.reportType).map(([type, selected]) => 
                          selected && (
                            <Badge key={type} variant="secondary" className="text-sm px-3 py-1 capitalize">
                              <FileText className="mr-1 h-3 w-3" />
                              {type}
                            </Badge>
                          )
                        )}
                      </div>
                    )}
                  </div>

                  <Separator />

                  <div className="space-y-3">
                    <Label className="text-sm font-medium flex items-center gap-2">
                      <MessageSquare className="h-4 w-4" />
                      Solution
                    </Label>
                    {isEditing ? (
                      <Textarea
                        value={formData.solution}
                        onChange={(e) => handleFormChange("solution", e.target.value)}
                        placeholder="Enter solution details"
                        rows={4}
                        className="resize-none"
                      />
                    ) : (
                      <div className="p-3 bg-muted/50 rounded-md border min-h-[100px]">
                        <p className="text-sm whitespace-pre-wrap leading-relaxed">
                          {ticket.solution || "No solution provided"}
                        </p>
                      </div>
                    )}
                  </div>

                  <Separator />

                  <div className="space-y-3">
                    <Label className="text-sm font-medium">Access Control</Label>
                    <div className="p-4 bg-muted/30 rounded-md border">
                      <div className="flex items-center space-x-3">
                        <Checkbox
                          id="openTicket"
                          checked={isEditing ? formData.isOpenTicket : ticket.isOpenTicket}
                          onCheckedChange={(checked) => handleFormChange("isOpenTicket", checked)}
                          disabled={!isEditing}
                        />
                        <Label htmlFor="openTicket" className="text-sm">
                          Open Ticket (visible to all departments)
                        </Label>
                      </div>
                    </div>
                  </div>

                  <Separator />

                  {/* Media Management Section - Only show in edit mode */}
                  {isEditing && (
                    <>
                      <div className="space-y-6">
                        <TicketImageUpload
                          images={formData.images}
                          imageFiles={formData.imageFiles}
                          onImagesChange={handleImagesChange}
                          onImageFilesChange={handleImageFilesChange}
                          maxImages={5}
                        />
                        
                        <TicketVideoUpload
                          videos={formData.videos}
                          videoFiles={formData.videoFiles}
                          onVideosChange={handleVideosChange}
                          onVideoFilesChange={handleVideoFilesChange}
                          maxVideos={3}
                          maxFileSize={4 * 1024 * 1024} // 4MB
                        />
                      </div>

                      <Separator />
                    </>
                  )}

                  <div className="space-y-3">
                    <Label className="text-sm font-medium flex items-center gap-2">
                      <Clock className="h-4 w-4" />
                      Timeline
                    </Label>
                    <div className="space-y-3 p-4 bg-muted/30 rounded-md border">
                      <div className="flex items-center gap-3">
                        <Calendar className="h-4 w-4 text-muted-foreground" />
                        <div>
                          <p className="text-sm font-medium">Created</p>
                          <p className="text-xs text-muted-foreground">{formatDate(ticket.loggedDateTime)}</p>
                        </div>
                      </div>
                      {ticket.ticketCloseDate && (
                        <div className="flex items-center gap-3">
                          <Calendar className="h-4 w-4 text-muted-foreground" />
                          <div>
                            <p className="text-sm font-medium">Closed</p>
                            <p className="text-xs text-muted-foreground">{formatDate(ticket.ticketCloseDate)}</p>
                          </div>
                        </div>
                      )}
                      {ticket.totalTime && (
                        <div className="flex items-center gap-3">
                          <Clock className="h-4 w-4 text-muted-foreground" />
                          <div>
                            <p className="text-sm font-medium">Total Time</p>
                            <p className="text-xs text-muted-foreground">{ticket.totalTime} hours</p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
  )
}
