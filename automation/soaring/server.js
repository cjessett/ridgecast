import {createServer} from 'node:http'
import {GoogleAuth} from 'google-auth-library'
import maxmind from 'maxmind'
import {handler} from './derived.js'

const db=await maxmind.open('node_modules/@ip-location-db/geo-whois-asn-country-mmdb/geo-whois-asn-country.mmdb')
const auth=new GoogleAuth({scopes:['https://www.googleapis.com/auth/devstorage.read_only']})
const url='https://storage.googleapis.com/storage/v1/b/wn3-forecast-518402-ridgecast-wn3/o/ridgecast-wn3.json?alt=media'
async function read(){
 const client=await auth.getClient()
 return (await client.request({url,timeout:8000,responseType:'json',retry:false})).data
}
createServer(handler(read,ip=>db.get(ip)?.country_code)).listen(Number(process.env.PORT||8080),'0.0.0.0')
