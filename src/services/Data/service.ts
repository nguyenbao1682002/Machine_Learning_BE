import axios from 'axios'
import dayjs from 'dayjs'
import { QueryResponse } from 'dynamoose/dist/ItemRetriever'
import * as lodash from 'lodash'
import { getPartitionKey_SensorData } from '~aws_resources/dynamodb/middlewares'
import { Cache, Factory, ICache, IFactory, IRawSensorData, ISensorData, ISensorDataFeedback, RawSensorData, SensorData, SensorDataFeedback } from '~aws_resources/dynamodb/tables/'
import { CACHE_SORT_KEY } from '~aws_resources/dynamodb/tables/Cache/types'
import { IActionHandlerParams } from '~core/rest-handler/RestHandler'
import * as Types from './types'

export class DataService {
  // RawDB
  public static async rawDBInsertData(params: IActionHandlerParams<IRawSensorData>): Promise<boolean> {
    await RawSensorData.model.create({ ...params.bodyPayload, FactoryId: params.authData.FactoryId })
    return true
  }

  public static async rawDBGetData(params: IActionHandlerParams<Types.IRawDBGetData>): Promise<IRawSensorData> {
    const data = await RawSensorData.model.get({
      FactoryId_Date: getPartitionKey_SensorData({ FactoryId: params.authData.FactoryId, Date: params.bodyPayload.Date }),
      Time: params.bodyPayload.Time,
    })
    return data
  }

  public static async rawDBQueryData(params: IActionHandlerParams<Types.IRawDBQueryData>): Promise<QueryResponse<IRawSensorData>> {
    const queryParams = {
      FactoryId_Date: getPartitionKey_SensorData({ FactoryId: params.authData.FactoryId, Date: params.bodyPayload.Date }),
    }
    if (params.bodyPayload.Time) {
      queryParams['Time'] = params.bodyPayload.Time
    }
    let query = RawSensorData.model.query(queryParams)
    if (params.bodyPayload.sort) {
      query = query.sort(params.bodyPayload.sort)
    }
    if (params.bodyPayload.limit) {
      query = query.limit(params.bodyPayload.limit)
    }
    const data = await query.exec()
    return data
  }

  // AppDB
  public static async appDBGetData(params: IActionHandlerParams<Types.IAppDBGetData>): Promise<ISensorData> {
    const data = await SensorData.model.get({
      FactoryId_Date: getPartitionKey_SensorData({ FactoryId: params.authData.FactoryId, Date: params.bodyPayload.Date }),
      Time: params.bodyPayload.Time,
    })
    return data
  }

  public static async appDBGetDataForDashboard(params: IActionHandlerParams): Promise<Partial<ISensorData>[]> {
    const data = await DataService.appDBQueryLastItemsOfSensorData({ factoryId: params.authData.FactoryId, numberOfItems: 120 })
    return data
  }

  public static async appDBQueryData(params: IActionHandlerParams<Types.IAppDBQueryData>): Promise<QueryResponse<ISensorData>> {
    const queryParams = {
      FactoryId_Date: getPartitionKey_SensorData({ FactoryId: params.authData.FactoryId, Date: params.bodyPayload.Date }),
    }
    if (params.bodyPayload.Time) {
      queryParams['Time'] = params.bodyPayload.Time
    }
    let query = SensorData.model.query(queryParams)
    if (params.bodyPayload.sort) {
      query = query.sort(params.bodyPayload.sort)
    }
    if (params.bodyPayload.limit) {
      query = query.limit(params.bodyPayload.limit)
    }
    const data = await query.exec()
    return data
  }

  public static async appDBQueryLastItemsOfSensorData(params: { numberOfItems: number; factoryId: string }): Promise<Partial<ISensorData>[]> {
    const now = dayjs()
    const arrItems = await SensorData.model
      .query({ FactoryId_Date: getPartitionKey_SensorData({ Date: now.format('YYYY-MM-DD'), FactoryId: params.factoryId }) })
      .sort('descending')
      .limit(params.numberOfItems)
      .exec()
    return arrItems.map((e) => e).reverse()
  }

  // Threshold
  public static async getFactoryData(params: IActionHandlerParams): Promise<IFactory['ThresholdData']> {
    const data = await Factory.model.get({
      FactoryId: params.authData.FactoryId,
    })
    return data.ThresholdData
  }

  public static async updateFactoryData(params: IActionHandlerParams<Types.IUpdateThreshold>): Promise<Types.IUpdateThresholdResponse> {
    if (Object.values(params.bodyPayload).every((threshold) => Number(threshold.min) <= Number(threshold.max)) === false) {
      throw new Error('Max values has to be greater than min values!')
    }

    const data = await Factory.model.get({ FactoryId: params.authData.FactoryId })

    for (const [key, threshold] of Object.entries(params.bodyPayload ?? {})) {
      threshold.min = Number(threshold.min)
      threshold.max = Number(threshold.max)
      if (typeof data.ThresholdData[key as keyof ISensorData['SensorData']]?.enableAlert !== 'boolean') {
        threshold.enableAlert = true
      }
    }

    if (!data) {
      throw new Error("Cannot update Factory's threshold!")
    }

    data.ThresholdData = lodash.merge(data.ThresholdData, params.bodyPayload ?? {})
    await data.save()

    return {
      message: 'Updated threshold successfully!!!',
      threshold: data.ThresholdData,
    }
  }

  public static async toggleEnableAlert(params: IActionHandlerParams<Types.IToggleEnableAlert>): Promise<boolean> {
    const data = await Factory.model.get({ FactoryId: params.authData.FactoryId })

    if (!data) {
      throw new Error("Cannot update Factory's threshold!")
    }

    if (!(typeof data.ThresholdData[params.bodyPayload.key] === 'object')) {
      throw new Error('Invalid threshold key!')
    }

    data.ThresholdData[params.bodyPayload.key].enableAlert = params.bodyPayload.enableAlert

    await data.save()

    return true
  }

  // Feedback
  public static async getFeedbackTicket(params: IActionHandlerParams<Types.IGetFeedbackTicket>): Promise<ISensorData[]> {
    // 3 latest items
    const targetTime = dayjs(`${params.bodyPayload.Date} ${params.bodyPayload.Time}`, 'YYYY-MM-DD HH:mm:ss')
    const latestTimes: dayjs.Dayjs[] = []
    for (let i = 0; i < 4; i++) {
      latestTimes.push(targetTime.subtract(i, 'minute'))
    }
    const latestItems = await SensorData.model.batchGet(
      latestTimes.map((dateTime) => ({
        FactoryId_Date: `${params.authData.FactoryId}::${dateTime.format('YYYY-MM-DD')}`,
        Time: dateTime.format('HH:mm:ss'),
      })),
    )
    return latestItems
  }

  public static async saveFeedback(params: IActionHandlerParams<Types.ISaveFeedback>): Promise<boolean> {
    const data = await SensorData.model.get({
      FactoryId_Date: getPartitionKey_SensorData({ FactoryId: params.authData.FactoryId, Date: params.bodyPayload.Date }),
      Time: params.bodyPayload.Time,
    })
    if (!data) {
      throw new Error('Invalid data to feedback!')
    }

    await SensorDataFeedback.model.create({
      ...data,
      Feedback: params.bodyPayload.Feedback,
    })

    return true
  }

  public static async getListOfFeedbacks(params: IActionHandlerParams<Types.IGetListOfFeedbacks>): Promise<ISensorDataFeedback[]> {
    const from = dayjs(params.bodyPayload.From, 'YYYY-MM-DD HH:mm:ss')
    const to = dayjs(params.bodyPayload.To, 'YYYY-MM-DD HH:mm:ss')

    if (!(from.isValid() && to.isValid())) {
      throw new Error('Invalid date time!')
    }

    const response = await SensorDataFeedback.model
      .scan({
        FactoryId: params.authData.FactoryId,
        CreatedAt: { between: [from.toDate().getTime(), to.toDate().getTime()] },
      })
      .exec()

    return response
  }

  public static async getSingleFeedback(params: IActionHandlerParams<Types.IGetSingleFeedback>): Promise<ISensorDataFeedback> {
    const response: ISensorDataFeedback[] = await SensorDataFeedback.model
      .query({
        FactoryId_Date: getPartitionKey_SensorData({ FactoryId: params.authData.FactoryId, Date: params.bodyPayload.Date }),
        Hash: params.bodyPayload.Hash,
      })
      .exec()

    return response?.[0] ?? null
  }

  // Issue
  public static async updateAcknowledge(params: IActionHandlerParams<Types.IIssueUpdateAcknowledge>): Promise<Types.IIssueUpdateAcknowledgeResponse> {
    const data = await SensorData.model.get({
      FactoryId_Date: getPartitionKey_SensorData({ FactoryId: params.authData.FactoryId, Date: params.bodyPayload.Date }),
      Time: params.bodyPayload.Time,
    })

    if (!data) {
      throw new Error('Failed to update')
    }

    if (data && data.Issues && data.Issues.length > 0) {
      const foundIssue = data.Issues.find((item) => item.ID === params.bodyPayload.ID)
      if (foundIssue) {
        foundIssue.Acknowledge = true
      } else {
        throw new Error('Nothing to update!!!')
      }
    } else {
      throw new Error('Not found Issue to update!!!')
    }

    await data.save()

    // Find in cache and update
    const lastSensorDataIssues = await Cache.model.get({
      FactoryId: params.authData.FactoryId,
      CacheKey: CACHE_SORT_KEY.LAST_SENSOR_DATA_ISSUES,
    })
    if (lastSensorDataIssues) {
      try {
        const lastIssuesInDB = JSON.parse(lastSensorDataIssues.Data)
        if (Array.isArray(lastIssuesInDB)) {
          for (const item of lastIssuesInDB) {
            if (item.ID === params.bodyPayload.ID) {
              item.Acknowledge = true
            }
          }
          await Cache.model.update({
            FactoryId: params.authData.FactoryId,
            CacheKey: CACHE_SORT_KEY.LAST_SENSOR_DATA_ISSUES,
            Data: JSON.stringify(lastIssuesInDB),
          })
        }
      } catch (error) {
        console.log('error', error)
      }
    }

    return {
      message: 'Update successfully',
      updateData: data,
    }
  }

  public static async getListOfIssues(params: IActionHandlerParams<Types.IGetListOfIssues>): Promise<ISensorData[]> {
    const queryParams = {
      FactoryId_Date: getPartitionKey_SensorData({ FactoryId: params.authData.FactoryId, Date: params.bodyPayload.Date }),
    }
    if (params.bodyPayload.Time) {
      queryParams['Time'] = params.bodyPayload.Time
    }
    let query = SensorData.model.query(queryParams).attributes(['Issues'])
    if (params.bodyPayload.sort) {
      query = query.sort(params.bodyPayload.sort)
    }
    if (params.bodyPayload.limit) {
      query = query.limit(params.bodyPayload.limit)
    }
    const data = await query.exec()
    return data
  }

  // Cache
  public static async cacheGetData(params: IActionHandlerParams<Types.ICacheGetData>): Promise<ICache> {
    const data = await Cache.model.get({
      FactoryId: params.authData.FactoryId,
      CacheKey: params.bodyPayload.key,
    })
    return data
  }

  // Playback
  public static async playbackGetData(params: IActionHandlerParams<Types.IGetPlaybackData>) {
    const response = await axios.post('http://54.251.242.155:8082/Playback', {
      filter: {
        start_date: dayjs(params.bodyPayload.filter.startDate).format('YYYY-MM-DD HH:mm:ss'),
        end_date: dayjs(params.bodyPayload.filter.endDate).format('YYYY-MM-DD HH:mm:ss'),
      },
      pagination: params.bodyPayload.page ?? 1,
      page_size: params.bodyPayload.pageSize ?? 20,
    })

    return response.data
  }

  // Anomaly detect
  public static async anomalyDetectGetData(params: IActionHandlerParams<Types.IGetAnomalyDetectData>) {
    const response = await axios.post('http://54.251.242.155:8088/anomaly_detect', {
      state: {
        Pyrometer: params.bodyPayload.state.Pyrometer,
        KilnInletTemp: params.bodyPayload.state.KilnInletTemp,
        KilnDriAmp: params.bodyPayload.state.KilnDriAmp,
        GA01_Oxi: params.bodyPayload.state.GA01_Oxi,
        GA02_Oxi: params.bodyPayload.state.GA02_Oxi,
        GA03_Oxi: params.bodyPayload.state.GA03_Oxi,
        CO: params.bodyPayload.state.CO,
        NOx: params.bodyPayload.state.NOx
      }
    })

    return response.data
  }

  // Recommend control
  public static async recommendControlGetData(params: IActionHandlerParams<Types.IGetRecommendControlData>) {
    const response = await axios.post('http://54.251.242.155:8088/recommend_control', {
      state: {
        Pyrometer: params.bodyPayload.state.Pyrometer,
        KilnInletTemp: params.bodyPayload.state.KilnInletTemp,
        KilnDriAmp: params.bodyPayload.state.KilnDriAmp,
        GA01_Oxi: params.bodyPayload.state.GA01_Oxi,
        GA02_Oxi: params.bodyPayload.state.GA02_Oxi,
        GA03_Oxi: params.bodyPayload.state.GA03_Oxi,
        CO: params.bodyPayload.state.CO,
        NOx: params.bodyPayload.state.NOx
      }
    })

    return response.data
  }

  // Post tesing playback data
  public static async postTestingPlaybackData(params: IActionHandlerParams<Types.IGetPostTestingPlayback>) {
    const response = await axios.post('http://54.251.242.155:8088/post_testing_playback_data', {
      state: {
        Pyrometer: params.bodyPayload.state.Pyrometer,
        KilnInletTemp: params.bodyPayload.state.KilnInletTemp,
        KilnDriAmp: params.bodyPayload.state.KilnDriAmp,
        GA01_Oxi: params.bodyPayload.state.GA01_Oxi,
        GA02_Oxi: params.bodyPayload.state.GA02_Oxi,
        GA03_Oxi: params.bodyPayload.state.GA03_Oxi,
        CO: params.bodyPayload.state.CO,
        NOx: params.bodyPayload.state.NOx,
      },
      prediction: params.bodyPayload.prediction,
      shap_explains: {
        Pyrometer: params.bodyPayload.shap_explains.Pyrometer,
        KilnDriAmp: params.bodyPayload.shap_explains.KilnDriAmp,
        KilnInletTemp: params.bodyPayload.shap_explains.KilnInletTemp,
        GA01_Oxi: params.bodyPayload.shap_explains.GA01_Oxi,
        GA02_Oxi: params.bodyPayload.shap_explains.GA02_Oxi,
        GA03_Oxi: params.bodyPayload.shap_explains.GA03_Oxi,
      },
      recommendation: {
        CoalSP: params.bodyPayload.recommendation.CoalSP,
        FanSP: params.bodyPayload.recommendation.FanSP,
        FurnaceSpeedSP: params.bodyPayload.recommendation.FurnaceSpeedSP,
        wait_min: params.bodyPayload.recommendation.wait_min,
        reason: params.bodyPayload.recommendation.reason
      }
    })

    return response.data
  }

  // Query tesing playback data
  public static async queryTestingPlaybackData(params: IActionHandlerParams<Types.IGetQueryTestingPlayback>) {
    const response = await axios.post('http://54.251.242.155:8088/query_testing_playback_data', {
      start_date: params.bodyPayload.start_date,
      end_date: params.bodyPayload.end_date,
      prediction: params.bodyPayload.prediction,
      limit: params.bodyPayload.limit,
    })

    return response.data
  }
}
