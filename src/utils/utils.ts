export const role = (item:any,groups:string)=>{
    const isAdmin=groups.includes("ADMIN");
    const isCustomer = groups.includes("CUSTOMER");
    if(!item){
        return false;
    }
    if(!isAdmin){
        if(!isCustomer){
            return false;
        }
    }
    return true;
}

 // group name of the cognito
 export const groupName = (claims:any)=>{
    const groupsClaim = claims?.["cognito:groups"];
    const groups =
      typeof groupsClaim === "string"
        ? groupsClaim.startsWith("[")
          ? JSON.parse(groupsClaim)
          : groupsClaim.split(",")
        : Array.isArray(groupsClaim)
          ? groupsClaim
          : [];
    return groups
 }

 // id generation and prefix
export const  Ids = async(items:Record<string,unknown>[],fieldName:string,startValue:number)=>{

     //const result = await IdList(TableName,projectionValue);
    const IDS = items.map(
       (item) => Number(item[fieldName])
     ).filter(Number.isFinite)

     const Id = Math.max(startValue, ...IDS) + 1;
     return Id;
 }

export const prefixIds = async (
    items: Record<string, unknown>[],
    fieldName: string,
    prefix: string,
    startValue: number
) => {
    const IDS = items
        .map((item) => Number(String(item[fieldName]).slice(2)))
        .filter(Number.isFinite);

    const accNumVal = Math.max(startValue, ...IDS) + 1;
    const accNum = prefix + accNumVal;

    return accNum;
};
 