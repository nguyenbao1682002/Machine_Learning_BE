import { SortOrder } from 'dynamoose/dist/General'
import { IFactory, ISensorData, ISensorDataFeedback } from '~aws_resources/dynamodb/tables/'
import { CACHE_SORT_KEY } from '~aws_resources/dynamodb/tables/Cache/types'

export interface IRawDBGetData {
  Date: ISensorData['Date']
  Time: ISensorData['Time']
}

export interface IRawDBQueryData {
  Date: string
  Time?: string
  sort?: SortOrder
  limit?: number
}

export interface IAppDBGetData {
  Date: ISensorData['Date']
  Time: ISensorData['Time']
}

export interface IIssueUpdateAcknowledge {
  Date: ISensorData['Date']
  Time: ISensorData['Time']
  ID: string
}

export interface IIssueUpdateAcknowledgeResponse {
  message: string
  updateData: ISensorData
}

export interface IAppDBQueryData {
  Date: string
  Time?: string
  sort?: SortOrder
  limit?: number
}

export type IUpdateThreshold = IFactory['ThresholdData']
export interface IUpdateThresholdResponse {
  message: string
  threshold: IFactory['ThresholdData']
}

export type IAddFeedback = ISensorDataFeedback

export type IToggleEnableAlert = {
  key: keyof IFactory['ThresholdData']
  enableAlert: boolean
}

export type IGetListOfIssues = {
  Date: string
  Time: string
  sort?: SortOrder
  limit?: number
}

export type IGetFeedbackTicket = {
  Date: string
  Time: string
}

export type ISaveFeedback = {
  Date: string
  Time: string
  Feedback: object
}

export type IGetListOfFeedbacks = {
  From: string
  To: string
}

export type IGetSingleFeedback = {
  Date: string
  Hash: string
}

export type ICacheGetData = {
  key: CACHE_SORT_KEY
}

export type IGetPlaybackData = {
  filter: {
    startDate: Date
    endDate: Date
  }
  page: number
  pageSize: number
}

export type IGetAnomalyDetectData = {
  state: {
    Pyrometer: number,
    KilnInletTemp: number,
    KilnDriAmp: number,
    GA01_Oxi: number,
    GA02_Oxi: number,
    GA03_Oxi: number,
    CO: number,
    NOx: number
  }
}

export type IGetRecommendControlData = {
  state: {
    Pyrometer: number,
    KilnInletTemp: number,
    KilnDriAmp: number,
    GA01_Oxi: number,
    GA02_Oxi: number,
    GA03_Oxi: number,
    CO: number,
    NOx: number
  }
}

export type IGetPostTestingPlayback = {
  state: {
    Pyrometer: number,
    KilnInletTemp: number,
    KilnDriAmp: number,
    GA01_Oxi: number,
    GA02_Oxi: number,
    GA03_Oxi: number,
    CO: number,
    NOx: number,
  },
  prediction: string,
  shap_explains: {
    Pyrometer: number,
    KilnDriAmp: number,
    KilnInletTemp: number,
    GA01_Oxi: number,
    GA02_Oxi: number,
    GA03_Oxi: number,
  },
  recommendation: {
    CoalSP: number,
    FanSP: number,
    FurnaceSpeedSP: number,
    wait_min: number,
    reason: string
  }
}

export type IGetQueryTestingPlayback = {
  start_date: string,
  end_date: string,
  prediction: string,
  limit: number,
}